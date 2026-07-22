import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { subscribeToRooms, joinRoom, deleteRoom } from "../services/roomService";
import type { Room, RoomType } from "../types";
import RoomCard from "../components/RoomCard";
import JoinRoomModal from "../components/JoinRoomModal";

type Filter = "all" | RoomType;

export default function RoomsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const teamFilter = searchParams.get("team") ?? "";

  const [rooms, setRooms] = useState<Room[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [codeRoom, setCodeRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribeToRooms((r) => {
      setRooms(r);
      setLoading(false);
    });
    return unsub;
  }, []);

  const visible = useMemo(() => {
    let list = rooms;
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
  }, [rooms, search, filter, teamFilter]);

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

  const confirmPrivateJoin = async () => {
    const room = codeRoom!;
    setCodeRoom(null);
    await joinRoom(room.roomId, user!.uid);
    navigate(`/rooms/${room.roomId}`);
  };

  const handleDelete = async (room: Room) => {
    if (window.confirm(`Delete room "${room.name}"? This cannot be undone.`)) {
      await deleteRoom(room.roomId);
    }
  };

  return (
    <div className="page">
      <div className="rooms-head">
        <div>
          <h1 className="page-title">
            {teamFilter ? `Rooms · ${teamFilter}` : "Rooms"}
          </h1>
          <p className="page-subtitle">
            {teamFilter
              ? `Watch parties featuring ${teamFilter}.`
              : "Find a watch party or start your own."}
          </p>
        </div>
        <button className="btn btn--primary" onClick={() => navigate("/rooms/new")}>
          + Create room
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
          ✕ Clear team filter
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
            />
          ))}
        </div>
      )}

      {codeRoom && (
        <JoinRoomModal
          room={codeRoom}
          onConfirm={confirmPrivateJoin}
          onClose={() => setCodeRoom(null)}
        />
      )}
    </div>
  );
}
