/** STUN finds a direct path. TURN relays the video when the two phones are on different networks. */
export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    {
      urls: [
        "stun:stun.l.google.com:19302",
        "stun:stun1.l.google.com:19302",
      ],
    },
    {
      urls: [
        "turn:openrelay.metered.ca:80",
        "turn:openrelay.metered.ca:443",
        "turn:openrelay.metered.ca:443?transport=tcp",
      ],
      username: "openrelayproject",
      credential: "openrelayproject",
    },
  ],
};

export const MAX_LIVE_CAMERAS = 4;
export const MEMBER_STALE_MS = 60_000;
export const MEMBER_HEARTBEAT_MS = 20_000;
