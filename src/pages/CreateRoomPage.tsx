import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { createRoom } from "../services/roomService";
import { getVideos, getSports, getTeams } from "../services/contentService";
import { isAllowedSport } from "../lib/sports";
import SelectMenu from "../components/SelectMenu";
import type { RoomType, Sport, StreamMode, Team, VideoContent } from "../types";

const ROOM_TYPES: { value: RoomType; label: string; hint: string }[] = [
  { value: "public", label: "Public", hint: "Anyone can join and rate the room." },
  { value: "private", label: "Private", hint: "Joining requires a 6-character access code." },
  { value: "rival", label: "Rival", hint: "Competitive room for opposing fan bases." },
];

const STREAM_MODES: { value: StreamMode; label: string; hint: string }[] = [
  { value: "none", label: "Chat only", hint: "No match feed — just chat and webcams." },
  { value: "youtube", label: "YouTube / library", hint: "Embed a video from the content library." },
  { value: "live", label: "Go live", hint: "A club or local host shares a camera or screen with the room." },
];

export default function CreateRoomPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isAdmin = profile?.role === "admin";

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [roomType, setRoomType] = useState<RoomType>("public");
  const [contentId, setContentId] = useState("");
  const [streamMode, setStreamMode] = useState<StreamMode>(
    params.get("live") === "1" ? "live" : "none"
  );
  const [sportName, setSportName] = useState("");
  const [team1, setTeam1] = useState("");
  const [team2, setTeam2] = useState("");
  const [videos, setVideos] = useState<VideoContent[]>([]);
  const [sports, setSports] = useState<Sport[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isAdmin) navigate("/admin", { replace: true });
  }, [isAdmin, navigate]);

  useEffect(() => {
    getVideos().then(setVideos).catch(console.error);
    getSports().then(setSports).catch(console.error);
    getTeams().then(setTeams).catch(console.error);
  }, []);

  const allowedSports = useMemo(
    () => sports.filter((sport) => isAllowedSport(sport.name)),
    [sports]
  );
  const allowedVideos = useMemo(
    () => videos.filter((video) => isAllowedSport(video.category)),
    [videos]
  );
  const sportTeams = useMemo(
    () =>
      teams.filter(
        (team) =>
          isAllowedSport(team.sport) && (!sportName || team.sport === sportName)
      ),
    [teams, sportName]
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Room name is required.");
      return;
    }
    setBusy(true);
    try {
      const roomId = await createRoom({
        name: name.trim(),
        description: description.trim(),
        roomType,
        contentId: streamMode === "youtube" ? contentId : "",
        streamMode,
        hostId: user!.uid,
        team1Name: team1,
        team2Name: team2,
      });
      navigate(`/rooms/${roomId}`, { replace: true });
    } catch (err) {
      setError((err as Error).message ?? "Failed to create room.");
      setBusy(false);
    }
  };

  return (
    <div className="page page--narrow">
      <h1 className="page-title">Create a room</h1>
      <p className="page-subtitle">
        Set up a watch party and invite your friends to join.
      </p>

      <form className="card create-form fade-up" onSubmit={submit}>
        <div>
          <label className="label">Room name *</label>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. El Clásico Watch Party"
            required
          />
        </div>

        <div>
          <label className="label">Description</label>
          <textarea
            className="textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What's this room about?"
          />
        </div>

        <div>
          <label className="label">Room type</label>
          <div className="create-form__types">
            {ROOM_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                className={`type-card ${roomType === t.value ? "type-card--active" : ""}`}
                onClick={() => setRoomType(t.value)}
              >
                <strong>{t.label}</strong>
                <span>{t.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Match feed</label>
          <div className="create-form__types">
            {STREAM_MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                className={`type-card ${streamMode === m.value ? "type-card--active" : ""}`}
                onClick={() => setStreamMode(m.value)}
              >
                <strong>{m.label}</strong>
                <span>{m.hint}</span>
              </button>
            ))}
          </div>
        </div>

        {streamMode === "youtube" && (
          <div>
            <label className="label">Video / stream</label>
            <SelectMenu
              ariaLabel="Video"
              placeholder="Select a video"
              value={contentId}
              onChange={setContentId}
              options={[
                { value: "", label: "Select a video" },
                ...allowedVideos.map((video) => ({
                  value: video.contentId,
                  label: video.title || video.contentId,
                })),
              ]}
            />
          </div>
        )}

        {streamMode === "live" && (
          <p className="create-form__hint">
            After you create the room, open it and share a camera or the screen.
            People in the room watch that picture directly.
          </p>
        )}

        <div className="create-form__row">
          <div>
            <label className="label">Sport</label>
            <SelectMenu
              ariaLabel="Sport"
              placeholder="Football or cricket"
              value={sportName}
              onChange={(next) => {
                setSportName(next);
                setTeam1("");
                setTeam2("");
              }}
              options={[
                { value: "", label: "Football or cricket" },
                ...allowedSports.map((sport) => ({
                  value: sport.name,
                  label: sport.name,
                })),
              ]}
            />
          </div>
          <div>
            <label className="label">Team 1</label>
            <SelectMenu
              ariaLabel="Team 1"
              placeholder="Select team"
              value={team1}
              onChange={setTeam1}
              options={[
                { value: "", label: "Select team" },
                ...sportTeams.map((team) => ({ value: team.name, label: team.name })),
              ]}
            />
          </div>
          <div>
            <label className="label">Team 2</label>
            <SelectMenu
              ariaLabel="Team 2"
              placeholder="Select team"
              value={team2}
              onChange={setTeam2}
              options={[
                { value: "", label: "Select team" },
                ...sportTeams
                  .filter((team) => team.name !== team1)
                  .map((team) => ({ value: team.name, label: team.name })),
              ]}
            />
          </div>
        </div>

        {error && <p className="error-text">{error}</p>}

        <div className="create-form__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => navigate(-1)}
          >
            Cancel
          </button>
          <button className="btn btn--primary" disabled={busy}>
            {busy ? "Creating…" : "Create room"}
          </button>
        </div>
      </form>
    </div>
  );
}
