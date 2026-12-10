import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { subscribeToRooms, joinRoom, deleteRoom } from "../services/roomService";
import { getTeams } from "../services/contentService";
import { buildTeamLogoMap } from "../lib/teamLogos";
import type { Room, RoomType, Team } from "../types";
import RoomCard from "../components/RoomCard";
import JoinRoomModal from "../components/JoinRoomModal";
import Icon from "../components/Icon";
import { confirmDialog } from "../components/ConfirmDialog";

type Filter = "all" | RoomType;

export default function RoomsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const teamFilter = searchParams.get("team") ?? "";
  const mineOnly = searchParams.get("mine") === "1";
  const qParam = searchParams.get("q") ?? "";

  const [rooms, setRooms] = useState<Room[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [search, setSearch] = useState(qParam);
  const [filter, setFilter] = useState<Filter>("all");
  const [codeRoom, setCodeRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSearch(qParam);
  }, [qParam]);

  useEffect(() => {
    const unsub = subscribeToRooms((r) => {
      setRooms(r);
      setLoading(false);
    });
    getTeams().then(setTeams).catch(console.error);
    return unsub;
  }, []);

  const teamLogos = useMemo(() => buildTeamLogoMap(teams), [teams]);

  const visible = useMemo(() => {
    let list = rooms;
    if (mineOnly) {
      list = list.filter(
        (r) => r.hostId === user!.uid || r.participants.includes(user!.uid)
      );
    }
    if (teamFilter) {
      list = list.filter(
        (r) => r.team1Name === teamFilter || r.team2Name === teamFilter
      );
    }
    if (filter !== "all") list = list.filter((r) => r.roomType === filter);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.team1Name.toLowerCase().includes(q) ||
          r.team2Name.toLowerCase().includes(q)
      );
    }
    return list;
  }, [rooms, search, filter, teamFilter, mineOnly, user]);

  const enterRoom = async (room: Room) => {
    if (
      room.roomType === "private" &&
      room.hostId !== user!.uid &&
      !room.participants.includes(user!.uid)
    ) {
      setCodeRoom(room);
      return;
    }
    await joinRoom(room.roomId, user!.uid);
    navigate(`/rooms/${room.roomId}`);
  };

  const confirmPrivateJoin = async (code: string) => {
    const room = codeRoom!;
    await joinRoom(room.roomId, user!.uid, code);
    setCodeRoom(null);
    navigate(`/rooms/${room.roomId}`);
  };

  const handleDelete = async (room: Room) => {
    if (
      await confirmDialog({
        title: "Delete this room?",
        message: `"${room.name}" and its chat will be removed for everyone. This cannot be undone.`,
        confirmLabel: "Delete room",
      })
    ) {
      await deleteRoom(room.roomId);
    }
  };

  return (
    <div className="page">
      <div className="rooms-head">
        <div>
          <h1 className="page-title">
            {mineOnly
              ? "My Rooms"
              : teamFilter
                ? `Rooms · ${teamFilter}`
                : "Browse Rooms"}
          </h1>
          <p className="page-subtitle">
            {mineOnly
              ? "Rooms you host or have joined."
              : teamFilter
                ? `Watch parties featuring ${teamFilter}.`
                : "Find a watch party or start your own."}
          </p>
        </div>
        <button className="btn btn--primary" onClick={() => navigate("/rooms/new")}>
          <Icon name="plus" size={16} strokeWidth={2.4} /> Create room
        </button>
      </div>

      <div className="rooms-toolbar">
        <input
          className="input rooms-toolbar__search"
          placeholder="Search rooms, teams…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="rooms-toolbar__filters">
          {(["all", "public", "private", "rival"] as Filter[]).map((f) => (
            <button
              key={f}
              className={`chip ${filter === f ? "chip--active" : ""}`}
              onClick={() => setFilter(f)}
            >
              {f === "all" ? "All" : f[0].toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {teamFilter && (
        <button className="btn btn--ghost btn--sm rooms-clear-filter" onClick={() => navigate("/rooms")}>
          <Icon name="close" size={14} /> Clear team filter
        </button>
      )}

      {loading ? (
        <div className="center-fill">
          <div className="spinner" />
        </div>
      ) : visible.length === 0 ? (
        <div className="empty-state card">
          <h3>No rooms found</h3>
          <p>Try a different search, or create the first room for this matchup.</p>
        </div>
      ) : (
        <div className="room-grid">
          {visible.map((room) => (
            <RoomCard
              key={room.roomId}
              room={room}
              isHost={room.hostId === user!.uid}
              onJoin={enterRoom}
              onDelete={handleDelete}
              teamLogos={teamLogos}
            />
          ))}
        </div>
      )}

      {codeRoom && (
        <JoinRoomModal
          room={codeRoom}
          onSubmit={confirmPrivateJoin}
          onClose={() => setCodeRoom(null)}
        />
      )}
    </div>
  );
}
