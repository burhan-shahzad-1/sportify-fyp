import { useEffect, useRef, useState } from "react";
import { publishPlayback, subscribeToPlayback } from "../services/playbackService";
import type { PlaybackState } from "../types";

interface YtPlayer {
  destroy: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (volume: number) => void;
  getCurrentTime: () => number;
  getPlayerState: () => number;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        options: {
          videoId: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: () => void;
            onStateChange?: (event: { data: number }) => void;
          };
        }
      ) => YtPlayer;
      PlayerState: { PLAYING: number; PAUSED: number; BUFFERING: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

const SEEK_DRIFT = 2;
let ytLoader: Promise<void> | null = null;

function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytLoader) return ytLoader;
  ytLoader = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(script);
    }
  });
  return ytLoader;
}

function formatClock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}

interface WatchPlayerProps {
  roomId: string;
  videoId: string;
  isHost: boolean;
  uid: string;
}

export default function WatchPlayer({ roomId, videoId, isHost, uid }: WatchPlayerProps) {
  const playerRef = useRef<YtPlayer | null>(null);
  const readyRef = useRef(false);
  const helloSeen = useRef(false);
  const bootedRef = useRef(false);
  const pendingRef = useRef<PlaybackState | null>(null);
  const suppressUntil = useRef(0);
  const isHostRef = useRef(isHost);
  const uidRef = useRef(uid);
  const roomRef = useRef(roomId);
  const videoRef = useRef(videoId);
  // Viewer paused on their own: stop following the host until they press play.
  const selfPausedRef = useRef(false);
  const lastStateAt = useRef(0);
  const [selfPaused, setSelfPaused] = useState(false);
  const [clock, setClock] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const domId = `watch-${roomId}`;

  useEffect(() => {
    isHostRef.current = isHost;
    uidRef.current = uid;
    roomRef.current = roomId;
    videoRef.current = videoId;
  }, [isHost, uid, roomId, videoId]);

  useEffect(() => {
    let cancelled = false;
    readyRef.current = false;
    helloSeen.current = false;
    bootedRef.current = false;

    const publish = (player: YtPlayer, isPlaying: boolean) => {
      const seconds = player.getCurrentTime();
      setClock(seconds);
      setPlaying(isPlaying);
      publishPlayback(roomRef.current, videoRef.current, seconds, isPlaying);
    };

    /** Where the host is now: last report plus the time since, if it was playing. */
    const hostSecondsNow = () => {
      const st = pendingRef.current;
      if (!st) return 0;
      return st.playing ? st.seconds + (Date.now() - lastStateAt.current) / 1000 : st.seconds;
    };

    const follow = (player: YtPlayer, state: PlaybackState) => {
      if (bootedRef.current && state.by === uidRef.current) return;
      if (!isHostRef.current && selfPausedRef.current) return;
      if (!state.videoId || state.videoId !== videoRef.current) {
        if (isHostRef.current && !bootedRef.current) {
          bootedRef.current = true;
          publish(player, false);
        }
        return;
      }
      bootedRef.current = true;
      suppressUntil.current = Date.now() + 1200;
      const local = player.getCurrentTime?.() ?? 0;
      if (Math.abs(local - state.seconds) > (state.playing ? SEEK_DRIFT : 0.6)) {
        player.seekTo(state.seconds, true);
      }
      if (state.playing) {
        player.playVideo();
        window.setTimeout(() => {
          const code = playerRef.current?.getPlayerState();
          const started =
            code === window.YT?.PlayerState.PLAYING ||
            code === window.YT?.PlayerState.BUFFERING;
          if (!started && !isHostRef.current) setNeedsTap(true);
        }, 500);
      } else {
        player.pauseVideo();
        setNeedsTap(false);
      }
      setClock(state.seconds);
      setPlaying(state.playing);
    };

    loadYouTubeApi()
      .then(() => {
        if (cancelled || !window.YT?.Player) return;
        const player = new window.YT.Player(domId, {
          videoId,
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            controls: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) return;
              playerRef.current = player;
              readyRef.current = true;
              if (helloSeen.current && pendingRef.current) follow(player, pendingRef.current);
            },
            onStateChange: (event) => {
              if (cancelled || !bootedRef.current) return;
              if (!isHostRef.current) {
                const YT = window.YT;
                if (!YT) return;
                if (event.data === YT.PlayerState.PAUSED) {
                  // Ignore pauses we caused by following the host; only count the viewer's own.
                  if (Date.now() < suppressUntil.current || !pendingRef.current?.playing) return;
                  selfPausedRef.current = true;
                  setSelfPaused(true);
                } else if (event.data === YT.PlayerState.PLAYING && selfPausedRef.current) {
                  // Viewer pressed play: jump back to where the host is now.
                  selfPausedRef.current = false;
                  setSelfPaused(false);
                  const st = pendingRef.current;
                  if (st) {
                    suppressUntil.current = Date.now() + 1200;
                    player.seekTo(hostSecondsNow(), true);
                    if (!st.playing) player.pauseVideo();
                  }
                }
                return;
              }
              if (Date.now() < suppressUntil.current) return;
              const playingNow = event.data === window.YT?.PlayerState.PLAYING;
              const paused = event.data === window.YT?.PlayerState.PAUSED;
              if (!playingNow && !paused) return;
              publish(player, playingNow);
            },
          },
        });
        playerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    const unsub = subscribeToPlayback(roomId, (state) => {
      pendingRef.current = state;
      lastStateAt.current = Date.now();
      helloSeen.current = true;
      const player = playerRef.current;
      if (!readyRef.current || !player) return;
      follow(player, state);
    });

    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!readyRef.current || !player) return;
      const now = player.getCurrentTime();
      const isPlaying = player.getPlayerState() === window.YT?.PlayerState.PLAYING;
      setClock(now);
      setPlaying(isPlaying);
      if (!isHostRef.current || !bootedRef.current) return;
      if (Date.now() < suppressUntil.current) return;
      publishPlayback(roomRef.current, videoRef.current, now, isPlaying);
    }, 2000);

    return () => {
      cancelled = true;
      readyRef.current = false;
      unsub();
      window.clearInterval(timer);
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [domId, isHost, roomId, videoId]);

  const turnSoundOn = () => {
    const player = playerRef.current;
    if (!player) return;
    player.unMute();
    player.setVolume(100);
    player.playVideo();
    setSoundOn(true);
    setNeedsTap(false);
  };

  return (
    <>
      <div className="watch-player">
        <div id={domId} />
      </div>
      <div className="watch-sync">
        {failed
          ? "Video could not load"
          : selfPaused
            ? "You paused · press play to catch up"
            : playing
            ? `Watching together · ${formatClock(clock)}`
            : `Paused together · ${formatClock(clock)}`}
      </div>
      {!soundOn && (
        <button type="button" className="watch-sync__join btn btn--primary btn--sm" onClick={turnSoundOn}>
          {needsTap ? "Tap for video and sound" : "Sound on"}
        </button>
      )}
    </>
  );
}
