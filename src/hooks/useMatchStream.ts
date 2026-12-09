import { useCallback, useEffect, useRef, useState } from "react";
import { RTC_CONFIG } from "../lib/webrtc";
import {
  helloMatch,
  sendMatchAudio,
  sendMatchFrame,
  sendMatchSignal,
  startMatch,
  stopMatch,
  stopMatchNow,
  subscribeToMatchAudio,
  subscribeToMatchFrames,
  subscribeToMatchSignals,
  subscribeToMatchStatus,
  subscribeToMatchViewers,
} from "../services/matchStreamService";
import { getSocket } from "../lib/socket";
import type { MatchSignal } from "../types";

export type MatchSource = "camera" | "screen";
export type CameraFacing = "user" | "environment";

interface PeerSlot {
  pc: RTCPeerConnection;
  queue: Promise<void>;
  remoteReady: boolean;
  iceQueue: RTCIceCandidateInit[];
  closed: boolean;
}

function stopTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

function captureError(err: unknown, source: MatchSource): string {
  if (!window.isSecureContext && source === "camera") {
    return "iPhone only opens the camera on an https link. Use the secure address, then tap Start camera again.";
  }
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
      return source === "screen"
        ? "Screen sharing was cancelled or blocked."
        : "Camera or microphone permission was blocked. Allow both, then try again.";
    }
    if (err.name === "NotSupportedError") {
      return source === "screen"
        ? "This window cannot share the screen. Open http://localhost:5173 in Chrome or Edge, then try Share screen again."
        : "Camera capture is not supported in this window.";
    }
    if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
      return "No camera was found on this device.";
    }
    if (err.name === "NotReadableError" || err.name === "TrackStartError") {
      return "Camera is already in use by another app.";
    }
    if (err.name === "AbortError") {
      return source === "screen" ? "Screen sharing was cancelled." : "Camera start was cancelled.";
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return "Could not start the match stream.";
}

const AUDIO_RATE = 16000;
const AUDIO_PACKET = 1600;

function primeAudio(): AudioContext | null {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    const ctx = new Ctx();
    void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function downsample(input: Float32Array, inRate: number): Int16Array {
  const ratio = inRate / AUDIO_RATE;
  const length = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count += 1;
    }
    const sample = Math.max(-1, Math.min(1, count ? sum / count : 0));
    out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return out;
}

async function attachMic(stream: MediaStream) {
  if (stream.getAudioTracks().length || !navigator.mediaDevices?.getUserMedia) return;
  try {
    const mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: false,
    });
    for (const track of mic.getAudioTracks()) stream.addTrack(track);
  } catch {
    // The picture can still go out if the microphone is unavailable.
  }
}

async function capture(source: MatchSource, facing: CameraFacing = "environment"): Promise<MediaStream> {
  if (source === "screen") {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new DOMException("Not supported", "NotSupportedError");
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotSupportedError") {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      } else {
        throw err;
      }
    }
    await attachMic(stream);
    return stream;
  }
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      "iPhone only opens the camera on an https link. Use the secure address, then tap Start camera again."
    );
  }
  const video = { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } };
  try {
    return await navigator.mediaDevices.getUserMedia({
      video,
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch (err) {
    if (
      err instanceof DOMException &&
      (err.name === "NotFoundError" || err.name === "OverconstrainedError")
    ) {
      return navigator.mediaDevices.getUserMedia({ video, audio: false });
    }
    throw err;
  }
}

export function useMatchStream(
  roomId: string | undefined,
  uid: string,
  isHost: boolean,
  enabled: boolean
) {
  const [publishing, setPublishing] = useState(false);
  const [hostLive, setHostLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [needsSoundTap, setNeedsSoundTap] = useState(false);
  const [source, setSource] = useState<MatchSource | null>(null);

  const peersRef = useRef(new Map<string, PeerSlot>());
  const earlyIceRef = useRef(new Map<string, RTCIceCandidateInit[]>());
  const pendingViewersRef = useRef(new Set<string>());
  const localStreamRef = useRef<MediaStream | null>(null);
  const publishingRef = useRef(false);
  const facingRef = useRef<CameraFacing>("environment");
  const relayStopRef = useRef<(() => void) | null>(null);
  const playRef = useRef<{ ctx: AudioContext | null; next: number }>({ ctx: null, next: 0 });
  const isHostRef = useRef(isHost);
  const roomIdRef = useRef(roomId);
  const uidRef = useRef(uid);
  const genRef = useRef(0);
  const stopRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    isHostRef.current = isHost;
    roomIdRef.current = roomId;
    uidRef.current = uid;
  }, [isHost, roomId, uid]);

  const clearRemote = useCallback(() => {
    setRemoteStream(null);
  }, []);

  const closePeer = useCallback((remoteUid: string) => {
    const slot = peersRef.current.get(remoteUid);
    if (!slot) return;
    slot.closed = true;
    slot.pc.onicecandidate = null;
    slot.pc.ontrack = null;
    slot.pc.oniceconnectionstatechange = null;
    slot.pc.close();
    peersRef.current.delete(remoteUid);
  }, []);

  const closeAllPeers = useCallback(() => {
    for (const remoteUid of [...peersRef.current.keys()]) closePeer(remoteUid);
    earlyIceRef.current.clear();
    pendingViewersRef.current.clear();
  }, [closePeer]);

  const stopFrameRelay = useCallback(() => {
    relayStopRef.current?.();
    relayStopRef.current = null;
  }, []);

  const clearFrame = useCallback(() => {
    setFrameUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  const startFrameRelay = useCallback((stream: MediaStream, currentRoom: string, primed: AudioContext | null) => {
    stopFrameRelay();
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "true");
    video.style.cssText = "position:fixed;width:2px;height:2px;opacity:0;pointer-events:none";
    video.srcObject = stream;
    document.body.appendChild(video);
    void video.play().catch(() => {});
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    let stopped = false;
    let pending = false;
    let timer = 0;
    const tick = () => {
      if (stopped) return;
      timer = window.setTimeout(tick, 160);
      if (pending || !ctx || video.readyState < 2 || !video.videoWidth) return;
      const scale = Math.min(1, 360 / video.videoWidth);
      const width = Math.max(2, Math.round(video.videoWidth * scale));
      const height = Math.max(2, Math.round(video.videoHeight * scale));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      ctx.drawImage(video, 0, 0, width, height);
      pending = true;
      canvas.toBlob((blob) => {
        pending = false;
        if (!blob || stopped || blob.size > 240000) return;
        void blob.arrayBuffer().then((frame) => {
          if (!stopped) sendMatchFrame(currentRoom, frame);
        });
      }, "image/jpeg", 0.42);
    };
    timer = window.setTimeout(tick, 160);

    let audioStop = () => {};
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length) {
      const audioCtx = primed ?? primeAudio();
      if (audioCtx) {
        void audioCtx.resume();
        const sourceNode = audioCtx.createMediaStreamSource(new MediaStream(audioTracks));
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        const sink = audioCtx.createGain();
        sink.gain.value = 0;
        let carry: number[] = [];
        processor.onaudioprocess = (event) => {
          if (stopped) return;
          const down = downsample(event.inputBuffer.getChannelData(0), audioCtx.sampleRate);
          for (let i = 0; i < down.length; i++) carry.push(down[i]);
          if (carry.length > AUDIO_PACKET * 5) carry = carry.slice(carry.length - AUDIO_PACKET * 4);
          while (carry.length >= AUDIO_PACKET) {
            const pcm = new Int16Array(carry.splice(0, AUDIO_PACKET));
            sendMatchAudio(currentRoom, pcm.buffer);
          }
        };
        sourceNode.connect(processor);
        processor.connect(sink);
        sink.connect(audioCtx.destination);
        audioStop = () => {
          processor.onaudioprocess = null;
          processor.disconnect();
          sourceNode.disconnect();
          sink.disconnect();
          void audioCtx.close().catch(() => {});
        };
      }
    } else {
      void primed?.close().catch(() => {});
    }

    relayStopRef.current = () => {
      stopped = true;
      window.clearTimeout(timer);
      video.pause();
      video.srcObject = null;
      video.remove();
      audioStop();
    };
  }, [stopFrameRelay]);

  const releaseLocal = useCallback(() => {
    publishingRef.current = false;
    setPublishing(false);
    setSource(null);
    stopTracks(localStreamRef.current);
    localStreamRef.current = null;
    setLocalStream(null);
    stopFrameRelay();
    closeAllPeers();
  }, [closeAllPeers, stopFrameRelay]);

  const flushIce = useCallback(async (slot: PeerSlot) => {
    if (!slot.remoteReady) return;
    const queued = slot.iceQueue.splice(0);
    for (const candidate of queued) {
      try {
        await slot.pc.addIceCandidate(candidate);
      } catch (err) {
        console.warn("match ICE", err);
      }
    }
  }, []);

  const enqueue = useCallback((slot: PeerSlot, task: () => Promise<void>) => {
    slot.queue = slot.queue.then(task).catch((err) => {
      console.warn("match signal", err);
    });
  }, []);

  const failConnection = useCallback((slot: PeerSlot) => {
    slot.pc.oniceconnectionstatechange = () => {
      if (slot.pc.iceConnectionState !== "failed") return;
      slot.pc.close();
    };
  }, []);

  const offerTo = useCallback(
    (viewerUid: string) => {
      const currentRoom = roomIdRef.current;
      const stream = localStreamRef.current;
      if (!currentRoom || !stream || !publishingRef.current || viewerUid === getSocket().id) {
        return;
      }
      closePeer(viewerUid);
      const pc = new RTCPeerConnection(RTC_CONFIG);
      const slot: PeerSlot = {
        pc,
        queue: Promise.resolve(),
        remoteReady: false,
        iceQueue: [],
        closed: false,
      };
      peersRef.current.set(viewerUid, slot);
      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }
      failConnection(slot);
      pc.onicecandidate = (ev) => {
        if (!ev.candidate || !roomIdRef.current) return;
        sendMatchSignal(roomIdRef.current, {
          to: viewerUid,
          type: "ice",
          candidate: ev.candidate.toJSON(),
        });
      };
      enqueue(slot, async () => {
        if (slot.closed || peersRef.current.get(viewerUid)?.pc !== pc) return;
        const offer = await pc.createOffer();
        if (!offer.sdp || peersRef.current.get(viewerUid)?.pc !== pc) return;
        await pc.setLocalDescription(offer);
        sendMatchSignal(currentRoom, {
          to: viewerUid,
          type: "offer",
          sdp: offer.sdp,
        });
      });
    },
    [closePeer, enqueue, failConnection]
  );

  const applySignal = useCallback(
    (signal: MatchSignal) => {
      const currentRoom = roomIdRef.current;
      if (!currentRoom || !signal.from || signal.from === getSocket().id) return;

      if (isHostRef.current) {
        if (!publishingRef.current) return;
        if (signal.type === "offer") return;
        const slot = peersRef.current.get(signal.from);
        if (!slot) return;
        enqueue(slot, async () => {
          if (slot.closed) return;
          if (signal.type === "answer" && signal.sdp) {
            await slot.pc.setRemoteDescription({ type: "answer", sdp: signal.sdp });
            slot.remoteReady = true;
            await flushIce(slot);
            return;
          }
          if (signal.type === "ice" && signal.candidate) {
            if (!slot.remoteReady) {
              slot.iceQueue.push(signal.candidate);
              return;
            }
            await slot.pc.addIceCandidate(signal.candidate);
          }
        });
        return;
      }

      if (signal.type === "answer") return;

      let slot = peersRef.current.get(signal.from);
      if (signal.type === "offer" && signal.sdp) {
        // Each host offer comes from a new peer connection, so replace ours.
        if (slot) {
          closePeer(signal.from);
          slot = undefined;
        }
        if (!slot) {
          const pc = new RTCPeerConnection(RTC_CONFIG);
          const queuedIce = earlyIceRef.current.get(signal.from) ?? [];
          earlyIceRef.current.delete(signal.from);
          slot = {
            pc,
            queue: Promise.resolve(),
            remoteReady: false,
            iceQueue: queuedIce,
            closed: false,
          };
          peersRef.current.set(signal.from, slot);
          failConnection(slot);
          pc.onicecandidate = (ev) => {
            if (!ev.candidate || !roomIdRef.current) return;
            sendMatchSignal(roomIdRef.current, {
              to: signal.from,
              type: "ice",
              candidate: ev.candidate.toJSON(),
            });
          };
          pc.ontrack = (ev) => {
            const incoming = ev.streams[0] ?? new MediaStream([ev.track]);
            setRemoteStream(incoming);
            setError(null);
            ev.track.addEventListener("ended", () => {
              setRemoteStream((current) => (current === incoming ? null : current));
            });
          };
        }
        const viewerSlot = slot;
        const offerSdp = signal.sdp;
        enqueue(viewerSlot, async () => {
          if (viewerSlot.closed || !offerSdp) return;
          await viewerSlot.pc.setRemoteDescription({ type: "offer", sdp: offerSdp });
          viewerSlot.remoteReady = true;
          await flushIce(viewerSlot);
          const answer = await viewerSlot.pc.createAnswer();
          if (!answer.sdp) return;
          await viewerSlot.pc.setLocalDescription(answer);
          sendMatchSignal(currentRoom, {
            to: signal.from,
            type: "answer",
            sdp: answer.sdp,
          });
        });
        return;
      }

      if (signal.type === "ice" && signal.candidate) {
        if (!slot) {
          const queued = earlyIceRef.current.get(signal.from) ?? [];
          queued.push(signal.candidate);
          earlyIceRef.current.set(signal.from, queued);
          return;
        }
        const viewerSlot = slot;
        const candidate = signal.candidate;
        enqueue(viewerSlot, async () => {
          if (viewerSlot.closed) return;
          if (!viewerSlot.remoteReady) {
            viewerSlot.iceQueue.push(candidate);
            return;
          }
          await viewerSlot.pc.addIceCandidate(candidate);
        });
      }
    },
    [closePeer, enqueue, failConnection, flushIce]
  );

  const applySignalRef = useRef(applySignal);
  const offerToRef = useRef(offerTo);
  const closePeerRef = useRef(closePeer);
  const closeAllPeersRef = useRef(closeAllPeers);
  const releaseLocalRef = useRef(releaseLocal);
  const clearRemoteRef = useRef(clearRemote);

  useEffect(() => {
    applySignalRef.current = applySignal;
    offerToRef.current = offerTo;
    closePeerRef.current = closePeer;
    closeAllPeersRef.current = closeAllPeers;
    releaseLocalRef.current = releaseLocal;
    clearRemoteRef.current = clearRemote;
  }, [applySignal, offerTo, closePeer, closeAllPeers, releaseLocal, clearRemote]);

  const stop = useCallback(async () => {
    genRef.current += 1;
    const currentRoom = roomIdRef.current;
    const wasPublishing = publishingRef.current;
    releaseLocal();
    clearRemote();
    setError(null);
    if (wasPublishing && currentRoom) {
      try {
        await stopMatch(currentRoom);
      } catch {
        stopMatchNow(currentRoom);
      }
    }
  }, [clearRemote, releaseLocal]);

  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  const start = useCallback(
    async (nextSource: MatchSource, facing: CameraFacing = "environment") => {
      if (!isHostRef.current || !roomIdRef.current || publishingRef.current || busy) return;
      const currentRoom = roomIdRef.current;
      const gen = genRef.current;
      const primed = primeAudio();
      setBusy(true);
      setError(null);
      try {
        const stream = await capture(nextSource, facing);
        if (genRef.current !== gen) {
          stopTracks(stream);
          void primed?.close().catch(() => {});
          return;
        }
        const videoTrack = stream.getVideoTracks()[0];
        if (!videoTrack) throw new Error("No video track was produced.");
        videoTrack.addEventListener("ended", () => {
          void stopRef.current();
        });
        facingRef.current = facing;
        localStreamRef.current = stream;
        setLocalStream(stream);
        setSource(nextSource);
        publishingRef.current = true;
        const viewers = await startMatch(currentRoom);
        if (genRef.current !== gen) {
          publishingRef.current = false;
          stopTracks(stream);
          localStreamRef.current = null;
          setLocalStream(null);
          stopMatchNow(currentRoom);
          void primed?.close().catch(() => {});
          return;
        }
        setPublishing(true);
        setHostLive(true);
        startFrameRelay(stream, currentRoom, primed);
        const targets = new Set([...viewers, ...pendingViewersRef.current]);
        pendingViewersRef.current.clear();
        for (const viewerUid of targets) offerToRef.current(viewerUid);
      } catch (err) {
        releaseLocal();
        void primed?.close().catch(() => {});
        stopMatchNow(currentRoom);
        setError(captureError(err, nextSource));
      } finally {
        setBusy(false);
      }
    },
    [busy, releaseLocal, startFrameRelay]
  );

  const flipCamera = useCallback(async () => {
    if (!publishingRef.current || busy) return;
    const next: CameraFacing = facingRef.current === "environment" ? "user" : "environment";
    const primed = primeAudio();
    setBusy(true);
    setError(null);
    try {
      const stream = await capture("camera", next);
      const track = stream.getVideoTracks()[0];
      if (!track) throw new Error("No video track was produced.");
      track.addEventListener("ended", () => {
        void stopRef.current();
      });
      for (const slot of peersRef.current.values()) {
        const sender = slot.pc.getSenders().find((item) => item.track?.kind === "video");
        if (sender) await sender.replaceTrack(track);
        else slot.pc.addTrack(track, stream);
      }
      stopTracks(localStreamRef.current);
      facingRef.current = next;
      localStreamRef.current = stream;
      setLocalStream(stream);
      setSource("camera");
      if (roomIdRef.current) startFrameRelay(stream, roomIdRef.current, primed);
      else void primed?.close().catch(() => {});
    } catch (err) {
      void primed?.close().catch(() => {});
      setError(captureError(err, "camera"));
    } finally {
      setBusy(false);
    }
  }, [busy, startFrameRelay]);

  const stopPlayback = useCallback(() => {
    const ctx = playRef.current.ctx;
    playRef.current.ctx = null;
    playRef.current.next = 0;
    setNeedsSoundTap(false);
    if (ctx) void ctx.close().catch(() => {});
  }, []);

  const enableSound = useCallback(async () => {
    const ctx = playRef.current.ctx ?? primeAudio();
    if (!ctx) return;
    playRef.current.ctx = ctx;
    try {
      await ctx.resume();
    } catch {
      setNeedsSoundTap(true);
      return;
    }
    playRef.current.next = ctx.currentTime + 0.12;
    setNeedsSoundTap(ctx.state !== "running");
  }, []);

  const playPcm = useCallback((pcm: Uint8Array) => {
    if (isHostRef.current || pcm.byteLength < 2) return;
    const ctx = playRef.current.ctx ?? primeAudio();
    if (!ctx) return;
    playRef.current.ctx = ctx;
    if (ctx.state !== "running") {
      setNeedsSoundTap(true);
      void ctx.resume().then(() => {
        if (playRef.current.ctx === ctx && ctx.state === "running") setNeedsSoundTap(false);
      });
      return;
    }
    setNeedsSoundTap(false);
    const aligned = new Uint8Array(pcm.byteLength - (pcm.byteLength % 2));
    aligned.set(pcm.subarray(0, aligned.byteLength));
    const samples = new Int16Array(aligned.buffer);
    const input = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) input[i] = samples[i] / 32768;
    const outLen = Math.max(1, Math.round((input.length * ctx.sampleRate) / AUDIO_RATE));
    const output = new Float32Array(outLen);
    const step = AUDIO_RATE / ctx.sampleRate;
    for (let i = 0; i < outLen; i++) {
      const pos = i * step;
      const i0 = Math.floor(pos);
      const i1 = Math.min(input.length - 1, i0 + 1);
      const frac = pos - i0;
      const left = input[i0] ?? 0;
      const right = input[i1] ?? left;
      output[i] = left + (right - left) * frac;
    }
    const buffer = ctx.createBuffer(1, output.length, ctx.sampleRate);
    buffer.copyToChannel(output, 0);
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(ctx.destination);
    let startAt = playRef.current.next;
    if (startAt < ctx.currentTime + 0.02 || startAt > ctx.currentTime + 0.6) {
      startAt = ctx.currentTime + 0.15;
    }
    node.start(startAt);
    playRef.current.next = startAt + buffer.duration;
  }, []);

  const playPcmRef = useRef(playPcm);
  const stopPlaybackRef = useRef(stopPlayback);
  useEffect(() => {
    playPcmRef.current = playPcm;
    stopPlaybackRef.current = stopPlayback;
  }, [playPcm, stopPlayback]);

  useEffect(() => {
    if (!enabled || !roomId || !uid) return;

    let helloGen = 0;
    const unsubStatus = subscribeToMatchStatus(roomId, (status) => {
      helloGen += 1;
      setHostLive(status.live);
      if (status.live) return;
      setError(null);
      if (!publishingRef.current) clearFrame();
      if (!publishingRef.current) stopPlaybackRef.current();
      if (publishingRef.current) {
        releaseLocalRef.current();
        return;
      }
      closeAllPeersRef.current();
      clearRemoteRef.current();
    });

    const unsubViewers = subscribeToMatchViewers(roomId, {
      onJoined: (remoteId) => {
        if (remoteId === getSocket().id) return;
        if (!publishingRef.current) {
          pendingViewersRef.current.add(remoteId);
          return;
        }
        offerToRef.current(remoteId);
      },
      onLeft: (viewerUid) => {
        pendingViewersRef.current.delete(viewerUid);
        closePeerRef.current(viewerUid);
      },
    });

    const unsubSignals = subscribeToMatchSignals(roomId, (signal) => {
      applySignalRef.current(signal);
    });

    const unsubFrames = subscribeToMatchFrames(roomId, (frame) => {
      if (isHostRef.current) return;
      const copy = new Uint8Array(frame.byteLength);
      copy.set(frame);
      const url = URL.createObjectURL(new Blob([copy], { type: "image/jpeg" }));
      setFrameUrl((prev) => {
        if (prev) window.setTimeout(() => URL.revokeObjectURL(prev), 400);
        return url;
      });
    });

    const unsubAudio = subscribeToMatchAudio(roomId, (pcm) => {
      playPcmRef.current(pcm);
    });

    const pullStatus = () => {
      const gen = ++helloGen;
      void helloMatch(roomId)
        .then((status) => {
          if (gen !== helloGen) return;
          setHostLive(status.live);
        })
        .catch((err) => {
          const message = err instanceof Error ? err.message : "";
          if (/disconnect/i.test(message)) return;
          console.warn("match hello", err);
        });
    };
    const socket = getSocket();
    const onConnect = () => {
      helloGen += 1;
      pullStatus();
    };
    pullStatus();
    socket.on("connect", onConnect);

    const onPageHide = () => {
      if (!publishingRef.current || !roomIdRef.current) return;
      stopTracks(localStreamRef.current);
      localStreamRef.current = null;
      publishingRef.current = false;
      relayStopRef.current?.();
      relayStopRef.current = null;
      for (const remoteUid of [...peersRef.current.keys()]) {
        peersRef.current.get(remoteUid)?.pc.close();
        peersRef.current.delete(remoteUid);
      }
      stopMatchNow(roomIdRef.current);
    };
    window.addEventListener("pagehide", onPageHide);

    return () => {
      genRef.current += 1;
      window.removeEventListener("pagehide", onPageHide);
      unsubStatus();
      unsubViewers();
      unsubSignals();
      unsubFrames();
      unsubAudio();
      stopPlaybackRef.current();
      socket.off("connect", onConnect);
      const currentRoom = roomId;
      const wasPublishing = publishingRef.current;
      releaseLocalRef.current();
      clearRemoteRef.current();
      setHostLive(false);
      if (wasPublishing) stopMatchNow(currentRoom);
    };
  }, [enabled, roomId, uid]);

  return {
    publishing,
    hostLive,
    busy,
    error,
    localStream,
    remoteStream,
    frameUrl,
    needsSoundTap,
    source,
    start,
    flipCamera,
    enableSound,
    stop,
  };
}
