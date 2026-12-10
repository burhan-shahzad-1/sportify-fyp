import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  subscribeToRoom,
  subscribeToMessages,
  sendMessage,
  deleteRoom,
  updateRoom,
  rateRoom,
  getUserRating,
  joinRoom,
  leaveRoom,
} from "../services/roomService";
import JoinRoomModal from "../components/JoinRoomModal";
import { getVideo, getYouTubeEmbedUrl, getYouTubeId, getVideos } from "../services/contentService";
import { getUserProfiles } from "../services/userService";
import type { Message, Room, StreamMode, VideoContent } from "../types";
import StarRating from "../components/StarRating";
import Avatar from "../components/Avatar";
import WebcamStrip from "../components/WebcamStrip";
import MatchPlayer, { type MatchPlayerStatus } from "../components/MatchPlayer";
import WatchPlayer from "../components/WatchPlayer";
import { useMatchStream } from "../hooks/useMatchStream";
import { useRoomWebcam } from "../hooks/useRoomWebcam";
import { isAllowedSport } from "../lib/sports";
import SelectMenu from "../components/SelectMenu";
import Icon from "../components/Icon";
import { confirmDialog } from "../components/ConfirmDialog";

const EMOJIS = ["🔥", "⚽", "🏏", "🎉", "😂", "😱", "👏", "💪", "❤️", "😭", "🥅", "🏆"];

function streamModeOf(room: Room): StreamMode {
  return room.streamMode || (room.contentId ? "youtube" : "none");
}

export default function RoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [room, setRoom] = useState<Room | null>(null);
  const [roomGone, setRoomGone] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [youtubeId, setYoutubeId] = useState<string | null>(null);
  const [myRating, setMyRating] = useState(0);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editStreamMode, setEditStreamMode] = useState<StreamMode>("none");
  const [editContentId, setEditContentId] = useState("");
  const [videos, setVideos] = useState<VideoContent[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const isHost = room?.hostId === user?.uid;
  const isAdmin = profile?.role === "admin";
  const displayName = profile?.displayName || user?.displayName || "Player";
  const mode = room ? streamModeOf(room) : "none";
  // Private rooms: anyone who is not the host, a member or an admin must enter the code first.
  const needsCode = Boolean(
    room &&
      user &&
      room.roomType === "private" &&
      !isHost &&
      !isAdmin &&
      !room.participants.includes(user.uid)
  );
  const inRoom = Boolean(roomId && room && !roomGone && user && !needsCode);
  // The server only sends the access code to the host, and broadcasts leave it out, so keep it.
  const [hostCode, setHostCode] = useState("");
  useEffect(() => {
    if (room?.roomCode) setHostCode(room.roomCode);
  }, [room?.roomCode]);
  const webcam = useRoomWebcam(roomId, user?.uid ?? "", displayName, inRoom);
  const match = useMatchStream(roomId, user?.uid ?? "", Boolean(isHost), inRoom);

  useEffect(() => {
    if (isHost && match.publishing && webcam.cameraOn) {
      void webcam.stopCamera();
    }
  }, [isHost, match.publishing, webcam.cameraOn, webcam.stopCamera]);

  useEffect(() => {
    if (!roomId) return;
    const unsubRoom = subscribeToRoom(roomId, (r) => {
      if (!r) {
        setRoomGone(true);
        return;
      }
      setRoom(r);
    });
    const unsubMsgs = subscribeToMessages(roomId, setMessages);
    getUserRating(roomId, user!.uid).then(setMyRating).catch(() => {});
    return () => {
      unsubRoom();
      unsubMsgs();
    };
  }, [roomId, user]);

  const contentId = room?.contentId;
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let url: string | null = null;
      let id: string | null = null;
      if (contentId) {
        const video = await getVideo(contentId).catch(() => null);
        url = getYouTubeEmbedUrl(video);
        id = getYouTubeId(video);
      }
      if (!cancelled) {
        setEmbedUrl(url);
        setYoutubeId(id);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [contentId]);

  // Resolve sender display names for messages missing senderName
  useEffect(() => {
    const unknown = [
      ...new Set(
        messages
          .filter((m) => !m.senderName && m.senderId && !names[m.senderId])
          .map((m) => m.senderId)
      ),
    ];
    if (unknown.length === 0) return;
    getUserProfiles(unknown)
      .then((profiles) => {
        setNames((prev) => {
          const next = { ...prev };
          for (const p of profiles) next[p.uid] = p.displayName || "Player";
          for (const uid of unknown) if (!next[uid]) next[uid] = "Player";
          return next;
        });
      })
      .catch(() => {});
  }, [messages, names]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || !roomId) return;
    setDraft("");
    setEmojiOpen(false);
    await sendMessage(
      roomId,
      user!.uid,
      profile?.displayName || user!.displayName || "Player",
      text
    );
  };

  const copyCode = async () => {
    if (!hostCode) return;
    await navigator.clipboard.writeText(hostCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleRate = async (stars: number) => {
    if (!roomId) return;
    setMyRating(stars);
    await rateRoom(roomId, user!.uid, stars);
  };

  const handleLeave = async () => {
    if (roomId && !isHost) await leaveRoom(roomId).catch(() => {});
    navigate("/", { replace: true });
  };

  const handleDelete = async () => {
    if (!roomId || !room) return;
    if (
      await confirmDialog({
        title: "Delete this room?",
        message: `"${room.name}" and its chat will be removed for everyone. This cannot be undone.`,
        confirmLabel: "Delete room",
      })
    ) {
      await deleteRoom(roomId);
      navigate("/rooms", { replace: true });
    }
  };

  const saveEdit = async () => {
    if (!roomId) return;
    await updateRoom(roomId, {
      name: editName.trim() || room!.name,
      description: editDesc.trim(),
      streamMode: editStreamMode,
      contentId: editStreamMode === "youtube" ? editContentId : "",
    });
    setEditing(false);
  };

  const matchVideos = useMemo(
    () => videos.filter((video) => isAllowedSport(video.category)),
    [videos]
  );

  const senderName = (m: Message) =>
    m.senderName || names[m.senderId] || "Player";

  const groupedMessages = useMemo(() => messages, [messages]);

  const showMatch = Boolean(
    room &&
      (mode === "live" ||
        match.publishing ||
        match.hostLive ||
        match.localStream ||
        match.remoteStream ||
        match.frameUrl)
  );

  const matchStatus: MatchPlayerStatus = isHost
    ? match.localStream
      ? "preview"
      : "offline"
    : match.remoteStream || match.frameUrl
      ? "live"
      : match.hostLive
        ? "connecting"
        : "offline";

  const matchDetail = match.error
    ? match.error
    : matchStatus === "connecting"
      ? "The host is live. The picture is coming through this link."
      : matchStatus === "offline"
        ? isHost
          ? "Pick a camera or share a window. People in this room see it here."
          : "The host is not sending a match stream."
        : null;

  if (roomGone) {
    return (
      <div className="page center-fill">
        <h2>This room no longer exists</h2>
        <p style={{ color: "var(--text-2)" }}>
          The host may have ended the watch party.
        </p>
        <button className="btn btn--primary" onClick={() => navigate("/rooms")}>
          Back to rooms
        </button>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="center-fill">
        <div className="spinner" />
      </div>
    );
  }

  if (needsCode) {
    return (
      <div className="page center-fill">
        <JoinRoomModal
          room={room}
          onSubmit={async (code) => {
            await joinRoom(room.roomId, user!.uid, code);
          }}
          onClose={() => navigate("/rooms", { replace: true })}
        />
      </div>
    );
  }

  return (
    <div className="page room-page">
      {/* Header */}
      <div className="room-header">
        <div className="room-header__info">
          <div className="room-header__title-row">
            <span className={`badge badge--${room.roomType}`}>{room.roomType}</span>
            {mode === "live" && <span className="badge badge--live">LIVE</span>}
            <h1>{room.name}</h1>
          </div>
          {room.description && <p>{room.description}</p>}
          {(room.team1Name || room.team2Name) && (
            <div className="room-header__match">
              <strong>{room.team1Name || "TBD"}</strong>
              <em>vs</em>
              <strong>{room.team2Name || "TBD"}</strong>
            </div>
          )}
        </div>
        <div className="room-header__actions">
          {/* Go-live controls only belong to Go Live rooms, not YouTube or embed rooms. */}
          {isHost && !isAdmin && (mode === "live" || match.publishing) &&
            (match.publishing ? (
              <>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  disabled={match.busy}
                  onClick={() => void match.flipCamera()}
                >
                  {match.busy ? "Switching…" : "Flip camera"}
                </button>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  onClick={() => void match.stop()}
                >
                  Stop
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={match.busy}
                  onClick={() => void match.start("camera", "environment")}
                >
                  {match.busy ? "Starting…" : "Back camera"}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  disabled={match.busy}
                  onClick={() => void match.start("camera", "user")}
                >
                  Front camera
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  disabled={match.busy}
                  onClick={() => void match.start("screen")}
                >
                  Share screen
                </button>
              </>
            ))}
          {!(isHost && match.publishing) && (
          <button
            className={`btn btn--sm ${webcam.cameraOn ? "btn--live" : "btn--ghost"}`}
            onClick={() =>
              webcam.cameraOn ? webcam.stopCamera() : webcam.startCamera()
            }
            disabled={webcam.busy || (!webcam.cameraOn && webcam.atLimit)}
            title={
              webcam.atLimit
                ? `This room already has ${webcam.maxCameras} live cameras`
                : webcam.cameraOn
                  ? "Stop sharing your camera"
                  : "Share your camera with the room"
            }
          >
            {webcam.busy
              ? "Starting…"
              : webcam.cameraOn
                ? "Stop camera"
                : webcam.atLimit
                  ? "Camera full"
                  : "Start camera"}
          </button>
          )}
          {room.roomType === "private" && isHost && hostCode && (
            <button className="btn btn--ghost btn--sm" onClick={copyCode}>
              {copied ? "Copied" : `Code: ${hostCode}`}
            </button>
          )}
          {isHost && (
            <>
              <button
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  setEditing(true);
                  setEditName(room.name);
                  setEditDesc(room.description);
                  setEditStreamMode(streamModeOf(room));
                  setEditContentId(room.contentId || "");
                  getVideos().then(setVideos).catch(() => {});
                }}
              >
                Edit
              </button>
              <button className="btn btn--danger btn--sm" onClick={handleDelete}>
                Delete room
              </button>
            </>
          )}
          <button className="btn btn--ghost btn--sm" onClick={handleLeave}>
            <Icon name="logout" size={14} /> Leave room
          </button>
        </div>
      </div>

      <div className="room-layout">
        <div className="room-video-col">
          <div className="room-video card">
            {showMatch ? (
              <MatchPlayer
                title={room.name}
                stream={isHost ? match.localStream : match.frameUrl ? null : match.remoteStream}
                frameUrl={isHost ? null : match.frameUrl}
                needsSoundTap={!isHost && match.needsSoundTap}
                onEnableSound={() => void match.enableSound()}
                status={matchStatus}
                detail={matchDetail}
                actions={
                  isHost && !isAdmin && matchStatus === "offline" ? (
                    <div className="match-player__actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={match.busy}
                        onClick={() => void match.start("camera", "environment")}
                      >
                        {match.busy ? "Starting…" : "Back camera"}
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={match.busy}
                        onClick={() => void match.start("camera", "user")}
                      >
                        Front camera
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={match.busy}
                        onClick={() => void match.start("screen")}
                      >
                        Share screen
                      </button>
                    </div>
                  ) : null
                }
              />
            ) : youtubeId && roomId && user ? (
              <WatchPlayer
                roomId={roomId}
                videoId={youtubeId}
                isHost={Boolean(isHost)}
                uid={user.uid}
              />
            ) : embedUrl ? (
              <iframe
                src={embedUrl}
                title={room.name}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div className="room-video__placeholder">
                <span><Icon name="screen" size={26} /></span>
                <p>No stream attached to this room</p>
                <small>The host can attach a YouTube video or go live from Edit.</small>
              </div>
            )}
          </div>
          <WebcamStrip
            localName={displayName}
            localStream={webcam.localStream}
            cameraOn={webcam.cameraOn}
            remotes={webcam.remotes}
          />
        </div>

        {/* Live chat */}
        <div className="room-chat card">
          <div className="room-chat__head">
            <h3>Match chat</h3>
            <span className="room-chat__live">
              <span className="room-chat__dot" /> LIVE
            </span>
          </div>

          <div className="room-chat__messages">
            {groupedMessages.length === 0 && (
              <p className="room-chat__empty">
                No messages yet. Kick things off.
              </p>
            )}
            {groupedMessages.map((m) =>
              m.messageType === "system" ? (
                <div key={m.messageId} className="chat-msg chat-msg--system">
                  {m.content}
                </div>
              ) : (
                <div
                  key={m.messageId}
                  className={`chat-msg ${m.senderId === user!.uid ? "chat-msg--mine" : ""}`}
                >
                  {m.senderId !== user!.uid && (
                    <Avatar name={senderName(m)} size={28} />
                  )}
                  <div className="chat-msg__bubble">
                    {m.senderId !== user!.uid && (
                      <span className="chat-msg__sender">{senderName(m)}</span>
                    )}
                    <span className="chat-msg__text">{m.content}</span>
                  </div>
                </div>
              )
            )}
            <div ref={chatEndRef} />
          </div>

          {emojiOpen && (
            <div className="emoji-bar">
              {EMOJIS.map((e) => (
                <button key={e} onClick={() => setDraft((d) => d + e)}>
                  {e}
                </button>
              ))}
            </div>
          )}

          <form className="room-chat__composer" onSubmit={send}>
            <button
              type="button"
              className="room-chat__emoji-toggle"
              onClick={() => setEmojiOpen((o) => !o)}
              title="Emoji"
            >
              <Icon name="smile" size={19} />
            </button>
            <input
              className="input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Send a message…"
              maxLength={500}
            />
            <button className="btn btn--primary" disabled={!draft.trim()}>
              Send
            </button>
          </form>
        </div>
      </div>

      {((match.error && !showMatch) || webcam.error || room.roomType === "public") && (
        <div className="room-extras">
          {match.error && !showMatch && <p className="error-text">{match.error}</p>}
          {webcam.error && <p className="error-text">{webcam.error}</p>}
          {room.roomType === "public" && (
            <div className="card room-rating">
              <div>
                <h4>Rate this room</h4>
                <small>
                  {room.totalRatings > 0
                    ? `${room.averageRating.toFixed(1)} average · ${room.totalRatings} rating${room.totalRatings > 1 ? "s" : ""}`
                    : "Be the first to rate"}
                </small>
              </div>
              <StarRating value={myRating} onChange={handleRate} size={26} />
            </div>
          )}
        </div>
      )}

      {/* Edit modal */}
      {editing && (
        <div className="modal-overlay" onClick={() => setEditing(false)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()}>
            <h3>Edit room</h3>
            <div className="modal__form">
              <div>
                <label className="label">Room name</label>
                <input
                  className="input"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  className="textarea"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Match feed</label>
                <SelectMenu
                  ariaLabel="Match feed"
                  placeholder="Choose an option"
                  value={editStreamMode}
                  onChange={(next) => setEditStreamMode(next as StreamMode)}
                  options={[
                    { value: "youtube", label: "YouTube / library" },
                    { value: "live", label: "Go live" },
                  ]}
                />
              </div>
              {editStreamMode === "youtube" && (
                <div>
                  <label className="label">Video</label>
                  <SelectMenu
                    ariaLabel="Video"
                    placeholder="Select a video"
                    value={editContentId}
                    onChange={setEditContentId}
                    options={[
                      { value: "", label: "Select a video" },
                      ...matchVideos.map((video) => ({
                        value: video.contentId,
                        label: video.title || video.contentId,
                      })),
                    ]}
                  />
                </div>
              )}
            </div>
            <div className="modal__actions">
              <button className="btn btn--ghost" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button className="btn btn--primary" onClick={saveEdit}>
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
