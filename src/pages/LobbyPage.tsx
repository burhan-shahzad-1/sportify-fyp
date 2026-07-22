import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { subscribeToRooms, joinRoom } from "../services/roomService";
import { getSports, getTeams } from "../services/contentService";
import type { Room, Sport, Team } from "../types";
import RoomCard from "../components/RoomCard";
import JoinRoomModal from "../components/JoinRoomModal";

export default function LobbyPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [sports, setSports] = useState<Sport[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [codeRoom, setCodeRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribeToRooms((r) => {
      setRooms(r);
      setLoading(false);
    });
    getSports().then(setSports).catch(console.error);
    getTeams().then(setTeams).catch(console.error);
    return unsub;
  }, []);

  const publicRooms = useMemo(
    () => rooms.filter((r) => r.roomType === "public"),
    [rooms]
  );
  const featured = publicRooms.slice(0, 4);

  const favoriteTeams = useMemo(() => {
    const favs = profile?.favoriteTeams ?? [];
    return teams.filter((t) => favs.includes(t.name));
  }, [teams, profile]);

  const teamsBySport = useMemo(() => {
    const map = new Map<string, Team[]>();
    for (const t of teams) {
      const key = t.sport || "Other";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    return map;
  }, [teams]);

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

  return (
    <div className="page">
      {/* Hero */}
      <section className="lobby-hero card">
        <div>
          <h1>
            Welcome back,{" "}
            <span className="text-gradient">
              {profile?.displayName || "Player"}
            </span>
          </h1>
          <p>
            Jump into a live room, catch up with friends, or start your own
            watch party.
          </p>
          <div className="lobby-hero__actions">
            <button
              className="btn btn--primary"
              onClick={() => navigate("/rooms/new")}
            >
              + Create a room
            </button>
            <button className="btn btn--ghost" onClick={() => navigate("/rooms")}>
              Browse all rooms
            </button>
          </div>
        </div>
      </section>

      <div className="lobby-layout">
        {/* Sidebar: favorite teams */}
        <aside className="lobby-sidebar">
          <div className="card lobby-sidebar__card">
            <h3>⭐ Favorite teams</h3>
            {favoriteTeams.length === 0 ? (
              <p className="lobby-sidebar__empty">
                No favorites yet — add teams from your{" "}
                <a href="/profile">profile</a>.
              </p>
            ) : (
              <ul>
                {favoriteTeams.map((t) => (
                  <li
                    key={t.id}
                    onClick={() =>
                      navigate(`/rooms?team=${encodeURIComponent(t.name)}`)
                    }
                  >
                    {t.logoUrl ? (
                      <img src={t.logoUrl} alt="" />
                    ) : (
                      <span className="lobby-sidebar__dot" />
                    )}
                    <span>{t.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Main content */}
        <div className="lobby-main">
          <section>
            <div className="section-head">
              <h2>🔥 Featured public rooms</h2>
              <button className="btn btn--ghost btn--sm" onClick={() => navigate("/rooms")}>
                View all
              </button>
            </div>
            {loading ? (
              <div className="center-fill" style={{ minHeight: 160 }}>
                <div className="spinner" />
              </div>
            ) : featured.length === 0 ? (
              <div className="empty-state card">
                <h3>No live rooms yet</h3>
                <p>Be the first — create a room and invite your friends.</p>
              </div>
            ) : (
              <div className="room-grid">
                {featured.map((room) => (
                  <RoomCard
                    key={room.roomId}
                    room={room}
                    isHost={room.hostId === user!.uid}
                    onJoin={enterRoom}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Sports rows */}
          {[...teamsBySport.entries()].map(([sportName, sportTeams]) => (
            <section key={sportName} className="sport-row">
              <div className="section-head">
                <h2>
                  {sports.find((s) => s.name === sportName)?.logoUrl ? (
                    <img
                      className="sport-row__icon"
                      src={sports.find((s) => s.name === sportName)!.logoUrl}
                      alt=""
                    />
                  ) : null}
                  {sportName}
                </h2>
              </div>
              <div className="team-strip">
                {sportTeams.map((t) => (
                  <button
                    key={t.id}
                    className="team-chip card card--hover"
                    onClick={() =>
                      navigate(`/rooms?team=${encodeURIComponent(t.name)}`)
                    }
                    title={`Find rooms for ${t.name}`}
                  >
                    {t.logoUrl && <img src={t.logoUrl} alt="" />}
                    <span>{t.name}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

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
