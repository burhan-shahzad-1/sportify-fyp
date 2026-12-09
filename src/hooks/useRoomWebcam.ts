import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  MEMBER_HEARTBEAT_MS,
  MEMBER_STALE_MS,
  RTC_CONFIG,
  MAX_LIVE_CAMERAS,
} from "../lib/webrtc";
import {
  assertCameraSlot,
  CameraLimitError,
  leaveLiveMember,
  sendWebcamSignal,
  subscribeToLiveMembers,
  subscribeToWebcamSignals,
  touchLiveMember,
  upsertLiveMember,
} from "../services/webcamService";
import type { LiveMember, WebcamSignal } from "../types";

export interface RemoteCamera {
  uid: string;
  displayName: string;
  stream: MediaStream | null;
}

interface PeerSlot {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  polite: boolean;
  chain: Promise<void>;
}

function cameraErrorMessage(err: unknown): string {
  if (!window.isSecureContext) {
    return "iPhone only opens the camera on an https link. Use the secure address, then tap Start camera again.";
  }
  if (err instanceof CameraLimitError) return err.message;
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
      return "Camera permission was blocked. Allow camera access in the browser and try again.";
    }
    if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
      return "No camera was found on this device.";
    }
    if (err.name === "NotReadableError" || err.name === "TrackStartError") {
      return "Camera is already in use by another app.";
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return "Could not start the camera.";
}

function isStale(seenAt: LiveMember["seenAt"]): boolean {
  if (seenAt == null) return false;
  return Date.now() - seenAt > MEMBER_STALE_MS;
}

function stopTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

function attachVideoTrack(pc: RTCPeerConnection, track: MediaStreamTrack | null) {
  const sender = pc.getTransceivers()[0]?.sender;
  if (sender) void sender.replaceTrack(track);
}

export function useRoomWebcam(
  roomId: string | undefined,
  uid: string,
  displayName: string,
  enabled: boolean
) {
  const [cameraOn, setCameraOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [othersOn, setOthersOn] = useState<LiveMember[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>(
    {}
  );
  const [cameraCount, setCameraCount] = useState(0);

  const peersRef = useRef(new Map<string, PeerSlot>());
  const pendingSignalsRef = useRef(new Map<string, WebcamSignal[]>());
  const localStreamRef = useRef<MediaStream | null>(null);
  const cameraOnRef = useRef(false);
  const displayNameRef = useRef(displayName);
  const sessionRef = useRef(0);

  const setRemoteStream = useCallback((remoteUid: string, stream: MediaStream | null) => {
    setRemoteStreams((prev) => {
      if (!stream) {
        if (!(remoteUid in prev)) return prev;
        const next = { ...prev };
        delete next[remoteUid];
        return next;
      }
      if (prev[remoteUid] === stream) return prev;
      return { ...prev, [remoteUid]: stream };
    });
  }, []);

  const closePeer = useCallback(
    (remoteUid: string) => {
      const slot = peersRef.current.get(remoteUid);
      if (!slot) return;
      slot.pc.onicecandidate = null;
      slot.pc.onnegotiationneeded = null;
      slot.pc.ontrack = null;
      slot.pc.close();
      peersRef.current.delete(remoteUid);
      pendingSignalsRef.current.delete(remoteUid);
      setRemoteStream(remoteUid, null);
    },
    [setRemoteStream]
  );

  const closeAllPeers = useCallback(() => {
    for (const uidKey of [...peersRef.current.keys()]) closePeer(uidKey);
  }, [closePeer]);

  const applySignal = useCallback(
    async (slot: PeerSlot, signal: WebcamSignal) => {
      const { pc } = slot;
      if (signal.type === "offer" || signal.type === "answer") {
        const description: RTCSessionDescriptionInit = {
          type: signal.type,
          sdp: signal.sdp,
        };
        const offerCollision =
          description.type === "offer" &&
          (slot.makingOffer || pc.signalingState !== "stable");
        slot.ignoreOffer = !slot.polite && offerCollision;
        if (slot.ignoreOffer) return;
        await pc.setRemoteDescription(description);
        if (description.type === "offer") {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (roomId && uid) {
            await sendWebcamSignal(roomId, {
              from: uid,
              to: signal.from,
              type: "answer",
              sdp: answer.sdp,
            });
          }
        }
        return;
      }
      if (signal.type === "ice" && signal.candidate) {
        try {
          await pc.addIceCandidate(signal.candidate);
        } catch (err) {
          if (!slot.ignoreOffer) console.warn("ICE candidate error", err);
        }
      }
    },
    [roomId, uid]
  );

  const ensurePeer = useCallback(
    (remoteUid: string) => {
      if (!roomId || !uid || remoteUid === uid) return;
      if (peersRef.current.has(remoteUid)) return;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const slot: PeerSlot = {
        pc,
        makingOffer: false,
        ignoreOffer: false,
        polite: uid > remoteUid,
        chain: Promise.resolve(),
      };
      peersRef.current.set(remoteUid, slot);

      pc.onicecandidate = (ev) => {
        if (!ev.candidate || !roomId) return;
        void sendWebcamSignal(roomId, {
          from: uid,
          to: remoteUid,
          type: "ice",
          candidate: ev.candidate.toJSON(),
        });
      };

      pc.onnegotiationneeded = () => {
        slot.chain = slot.chain
          .then(async () => {
            try {
              slot.makingOffer = true;
              const offer = await pc.createOffer();
              if (pc.signalingState !== "stable") return;
              await pc.setLocalDescription(offer);
              await sendWebcamSignal(roomId, {
                from: uid,
                to: remoteUid,
                type: "offer",
                sdp: offer.sdp,
              });
            } catch (err) {
              console.warn("negotiation failed", err);
            } finally {
              slot.makingOffer = false;
            }
          })
          .catch(() => {});
      };

      pc.ontrack = (ev) => {
        const stream = ev.streams[0] ?? new MediaStream([ev.track]);
        const refresh = () => {
          const live = stream
            .getVideoTracks()
            .some((t) => t.readyState === "live" && !t.muted);
          setRemoteStream(remoteUid, live ? stream : null);
        };
        ev.track.addEventListener("mute", refresh);
        ev.track.addEventListener("unmute", refresh);
        ev.track.addEventListener("ended", refresh);
        refresh();
      };

      pc.addTransceiver("video", { direction: "sendrecv" });
      const localTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
      if (localTrack) attachVideoTrack(pc, localTrack);

      const queued = pendingSignalsRef.current.get(remoteUid);
      if (queued?.length) {
        pendingSignalsRef.current.delete(remoteUid);
        for (const sig of queued) {
          slot.chain = slot.chain
            .then(() => applySignal(slot, sig))
            .catch((err) => console.warn("queued signal", err));
        }
      }
    },
    [applySignal, roomId, setRemoteStream, uid]
  );

  const ingestSignal = useCallback(
    (signal: WebcamSignal) => {
      if (!signal.from || signal.from === uid) return;
      const slot = peersRef.current.get(signal.from);
      if (!slot) {
        const q = pendingSignalsRef.current.get(signal.from) ?? [];
        q.push(signal);
        pendingSignalsRef.current.set(signal.from, q);
        return;
      }
      slot.chain = slot.chain
        .then(() => applySignal(slot, signal))
        .catch((err) => console.warn("signal", err));
    },
    [applySignal, uid]
  );

  const ensurePeerRef = useRef(ensurePeer);
  const ingestSignalRef = useRef(ingestSignal);
  const closePeerRef = useRef(closePeer);
  const closeAllPeersRef = useRef(closeAllPeers);

  useLayoutEffect(() => {
    displayNameRef.current = displayName;
    ensurePeerRef.current = ensurePeer;
    ingestSignalRef.current = ingestSignal;
    closePeerRef.current = closePeer;
    closeAllPeersRef.current = closeAllPeers;
  }, [displayName, ensurePeer, ingestSignal, closePeer, closeAllPeers]);

  useEffect(() => {
    if (!enabled || !roomId || !uid) return;

    let cancelled = false;
    const session = ++sessionRef.current;

    const unsubMembers = subscribeToLiveMembers(roomId, (members) => {
      if (cancelled) return;
      const live = members.filter((m) => m.uid === uid || !isStale(m.seenAt));
      const others = live.filter((m) => m.uid !== uid);
      const cameras = live.filter((m) => m.cameraOn);
      setCameraCount(cameras.length);
      setOthersOn(cameras.filter((m) => m.uid !== uid));

      const seen = new Set(others.map((m) => m.uid));
      for (const m of others) ensurePeerRef.current(m.uid);
      for (const remoteUid of [...peersRef.current.keys()]) {
        if (!seen.has(remoteUid)) closePeerRef.current(remoteUid);
      }
    });

    const unsubSignals = subscribeToWebcamSignals(roomId, uid, (signal) => {
      ingestSignalRef.current(signal);
    });

    void upsertLiveMember(roomId, displayNameRef.current, false).catch(
      (err) => {
        if (!cancelled) setError(cameraErrorMessage(err));
      }
    );

    const beat = window.setInterval(() => {
      void touchLiveMember(roomId, {
        displayName: displayNameRef.current,
        cameraOn: cameraOnRef.current,
      }).catch(() => {});
    }, MEMBER_HEARTBEAT_MS);

    const onPageHide = () => {
      stopTracks(localStreamRef.current);
      localStreamRef.current = null;
      closeAllPeersRef.current();
      void leaveLiveMember(roomId);
    };
    window.addEventListener("pagehide", onPageHide);

    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", onPageHide);
      window.clearInterval(beat);
      unsubMembers();
      unsubSignals();
      stopTracks(localStreamRef.current);
      localStreamRef.current = null;
      setLocalStream(null);
      setCameraOn(false);
      cameraOnRef.current = false;
      setOthersOn([]);
      setRemoteStreams({});
      setCameraCount(0);
      closeAllPeersRef.current();
      queueMicrotask(() => {
        // Compare against the latest session so Strict Mode remounts keep presence.
        // eslint-disable-next-line react-hooks/exhaustive-deps -- read latest session on purpose
        if (sessionRef.current !== session) return;
        void leaveLiveMember(roomId);
      });
    };
  }, [enabled, roomId, uid]);

  useEffect(() => {
    if (!enabled || !roomId || !uid) return;
    void touchLiveMember(roomId, { displayName }).catch(() => {});
  }, [displayName, enabled, roomId, uid]);

  const startCamera = useCallback(async (facing: "user" | "environment" = "user") => {
    if (!roomId || !uid || cameraOnRef.current || busy) return;
    setBusy(true);
    setError(null);
    let stream: MediaStream | null = null;
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "iPhone only opens the camera on an https link. Use the secure address, then tap Start camera again."
        );
      }
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing } },
        audio: false,
      });
      await assertCameraSlot(roomId);
      localStreamRef.current = stream;
      setLocalStream(stream);
      const track = stream.getVideoTracks()[0] ?? null;
      for (const slot of peersRef.current.values()) {
        attachVideoTrack(slot.pc, track);
      }
      await upsertLiveMember(roomId, displayNameRef.current, true);
      cameraOnRef.current = true;
      setCameraOn(true);
    } catch (err) {
      stopTracks(stream);
      stopTracks(localStreamRef.current);
      localStreamRef.current = null;
      setLocalStream(null);
      for (const slot of peersRef.current.values()) {
        attachVideoTrack(slot.pc, null);
      }
      setError(cameraErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }, [busy, roomId, uid]);

  const stopCamera = useCallback(async () => {
    if (!roomId || !uid) return;
    stopTracks(localStreamRef.current);
    localStreamRef.current = null;
    setLocalStream(null);
    for (const slot of peersRef.current.values()) {
      attachVideoTrack(slot.pc, null);
    }
    cameraOnRef.current = false;
    setCameraOn(false);
    setError(null);
    try {
      await upsertLiveMember(roomId, displayNameRef.current, false);
    } catch (err) {
      setError(cameraErrorMessage(err));
    }
  }, [roomId, uid]);

  const remotes: RemoteCamera[] = othersOn.map((m) => ({
    uid: m.uid,
    displayName: m.displayName || "Player",
    stream: remoteStreams[m.uid] ?? null,
  }));

  const atLimit = !cameraOn && cameraCount >= MAX_LIVE_CAMERAS;

  return {
    cameraOn,
    busy,
    error,
    localStream,
    remotes,
    startCamera,
    stopCamera,
    atLimit,
    cameraCount,
    maxCameras: MAX_LIVE_CAMERAS,
  };
}
