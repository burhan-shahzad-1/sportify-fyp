/** Public STUN only — enough for many networks. Add TURN later if peers can't connect. */
export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    {
      urls: [
        "stun:stun.l.google.com:19302",
        "stun:stun1.l.google.com:19302",
      ],
    },
  ],
};

export const MAX_LIVE_CAMERAS = 4;
export const MEMBER_STALE_MS = 60_000;
export const MEMBER_HEARTBEAT_MS = 20_000;
