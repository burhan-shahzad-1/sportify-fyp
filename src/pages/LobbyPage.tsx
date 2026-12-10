import heroPic from "../assets/login-stadium.jpg";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { subscribeToRooms, joinRoom, joinRoomByCode } from "../services/roomService";
import { getTeams } from "../services/contentService";
import { subscribeToFriendships } from "../services/friendService";
import { getUserProfiles } from "../services/userService";
import { buildTeamLogoMap } from "../lib/teamLogos";
import type { Room, Team, UserProfile, Friendship } from "../types";
import RoomCard from "../components/RoomCard";
import JoinRoomModal from "../components/JoinRoomModal";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import CountUp from "../components/CountUp";

export default function LobbyPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<UserProfile[]>([]);
  const [codeRoom, setCodeRoom] = useState<Room | null>(null);
  const [codeJoinOpen, setCodeJoinOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribeToRooms((r) => {
      setRooms(r);
      setLoading(false);
    });
    getTeams().then(setTeams).catch(console.error);
    return unsub;
  }, []);

  useEffect(() => {
    if (!user) return;
    return subscribeToFriendships(user.uid, setFriendships);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const ids = friendships
      .filter((f) => f.status === "accepted")
      .map((f) => (f.user1Id === user.uid ? f.user2Id : f.user1Id));
    if (ids.length === 0) {
      setFriendProfiles([]);
      return;
    }
    getUserProfiles(ids).then(setFriendProfiles).catch(console.error);
  }, [friendships, user]);

  const publicRooms = useMemo(
    () => rooms.filter((r) => r.roomType === "public" || r.roomType === "rival"),
    [rooms]
  );
  const featured = publicRooms.slice(0, 4);

  const teamLogos = useMemo(() => buildTeamLogoMap(teams), [teams]);

  const liveMatches = useMemo(
    () => rooms.filter((r) => r.team1Name && r.team2Name).length,
    [rooms]
  );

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

  const displayName = profile?.displayName || "Player";

  return (
    <div className="page lobby">
      <section className="lobby-hero">
        <div
          className="lobby-hero__copy lobby-hero__copy--pic"
          style={{ backgroundImage: `linear-gradient(rgba(0,0,0,.5), rgba(0,0,0,.8)), url(${heroPic})` }}
        >
          <p className="lobby-hero__eyebrow">Lobby · {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}</p>
          <h1>
            Welcome back, <span>{displayName}</span>
          </h1>
          <p className="lobby-hero__lead">
            Pick a room and watch with your friends, or start one and go live.
          </p>
          <div className="lobby-hero__actions">
            <button className="btn btn--primary" onClick={() => navigate("/rooms/new?live=1")}>
              <Icon name="broadcast" size={16} /> Go live
            </button>
            <button className="btn btn--ghost" onClick={() => setCodeJoinOpen(true)}>
              Join with code
            </button>
            <button className="btn btn--ghost" onClick={() => navigate("/rooms")}>
              Browse rooms
            </button>
          </div>
        </div>

        <aside className="lobby-board">
          <div className="lobby-board__head">
            <b>On now</b>
            <span>{publicRooms.length} open</span>
          </div>
          {publicRooms.length === 0 ? (
            <p className="lobby-board__empty">
              {loading ? "Loading rooms…" : "Nothing on right now. Start the first room."}
            </p>
          ) : (
            <ul className="lobby-board__list">
              {publicRooms.slice(0, 4).map((room, i) => (
                <li key={room.roomId}>
                  <button type="button" className="lobby-board__row" onClick={() => enterRoom(room)}>
                    <i>{String(i + 1).padStart(2, "0")}</i>
                    <span>
                      <strong>
                        {room.team1Name && room.team2Name
                          ? `${room.team1Name} v ${room.team2Name}`
                          : room.name}
                      </strong>
                      <small>{room.participants.length} watching</small>
                    </span>
                    <em>
                      <Icon name="arrow" size={15} />
                    </em>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </section>


      <section className="lobby-stats">
        <div className="lobby-stat">
          <span className="lobby-stat__icon lobby-stat__icon--purple"><Icon name="broadcast" size={20} /></span>
          <div>
            <strong><CountUp value={publicRooms.length} /></strong>
            <small>Live Rooms</small>
          </div>
        </div>
        <div className="lobby-stat">
          <span className="lobby-stat__icon lobby-stat__icon--blue"><Icon name="users" size={20} /></span>
          <div>
            <strong><CountUp value={friendProfiles.length} /></strong>
            <small>Friends Online</small>
          </div>
        </div>
        <div className="lobby-stat">
          <span className="lobby-stat__icon lobby-stat__icon--coral"><Icon name="play" size={18} /></span>
          <div>
            <strong><CountUp value={liveMatches} /></strong>
            <small>Live Matches</small>
          </div>
        </div>
      </section>

      <section className="lobby-section">
        <div className="section-head">
          <h2>Featured Rooms</h2>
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
                teamLogos={teamLogos}
              />
            ))}
          </div>
        )}
      </section>

      <section className="lobby-section">
        <div className="section-head">
          <h2>Friends Online</h2>
          <button className="btn btn--ghost btn--sm" onClick={() => navigate("/friends")}>
            View all
          </button>
        </div>
        {friendProfiles.length === 0 ? (
          <p className="lobby-muted">No friends yet — send a request from Friends.</p>
        ) : (
          <div className="friends-strip">
            {friendProfiles.slice(0, 8).map((f) => (
              <button
                key={f.uid}
                type="button"
                className="friends-strip__item"
                onClick={() => navigate("/friends")}
              >
                <Avatar name={f.displayName} src={f.profilePicUrl} size={52} />
                <span>{f.displayName.split(" ")[0]}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="lobby-section">
        <div className="section-head">
          <h2>Recent Activity</h2>
        </div>
        <div className="activity-list card">
          {rooms.slice(0, 4).map((room) => (
            <button
              key={room.roomId}
              type="button"
              className="activity-row"
              onClick={() => enterRoom(room)}
            >
              <span className="activity-row__icon"><Icon name={room.streamMode === "live" ? "broadcast" : "screen"} size={17} /></span>
              <div>
                <strong>{room.name}</strong>
                <small>
                  {room.participants.length} watching
                  {room.team1Name && room.team2Name
                    ? ` · ${room.team1Name} vs ${room.team2Name}`
                    : ""}
                </small>
              </div>
              <em>
                <Icon name="arrow" size={16} />
              </em>
            </button>
          ))}
          {rooms.length === 0 && (
            <p className="lobby-muted" style={{ padding: 16 }}>
              Activity will show up once rooms go live.
            </p>
          )}
        </div>
      </section>

      {codeRoom && (
        <JoinRoomModal
          room={codeRoom}
          onSubmit={confirmPrivateJoin}
          onClose={() => setCodeRoom(null)}
        />
      )}
      {codeJoinOpen && (
        <JoinRoomModal
          onSubmit={async (code) => {
            const room = await joinRoomByCode(code);
            setCodeJoinOpen(false);
            navigate(`/rooms/${room.roomId}`);
          }}
          onClose={() => setCodeJoinOpen(false)}
        />
      )}
    </div>
  );
}
