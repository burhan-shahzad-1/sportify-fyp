import type { Room } from "../types";
import { teamLogo } from "../lib/teamLogos";
import StarRating from "./StarRating";

interface RoomCardProps {
  room: Room;
  isHost: boolean;
  onJoin: (room: Room) => void;
  onDelete?: (room: Room) => void;
  teamLogos?: Record<string, string>;
}

function TeamMark({ name, logo }: { name: string; logo?: string }) {
  const initial = (name || "?").slice(0, 1).toUpperCase();
  return (
    <div className="room-card__team">
      <div className="room-card__crest">
        {logo ? (
          <img src={logo} alt={`${name} badge`} loading="lazy" />
        ) : (
          <span className="room-card__team-fallback">{initial}</span>
        )}
      </div>
      <small>{name || "TBD"}</small>
    </div>
  );
}

export default function RoomCard({
  room,
  isHost,
  onJoin,
  onDelete,
  teamLogos = {},
}: RoomCardProps) {
  const hasMatch = Boolean(room.team1Name || room.team2Name);
  const logo1 = teamLogo(room.team1Name, teamLogos);
  const logo2 = teamLogo(room.team2Name, teamLogos);

  return (
    <article className={`card card--hover room-card room-card--${room.roomType}`}>
      <div className="room-card__top">
        <div className="room-card__badges">
          <span className={`badge badge--${room.roomType}`}>{room.roomType}</span>
          {room.streamMode === "live" ? (
            <span className="badge badge--live">Live</span>
          ) : null}
        </div>
        {isHost && <span className="room-card__host-tag">HOST</span>}
      </div>

      {hasMatch ? (
        <div className="room-card__match">
          <TeamMark name={room.team1Name} logo={logo1} />
          <em>VS</em>
          <TeamMark name={room.team2Name} logo={logo2} />
        </div>
      ) : (
        <h3 className="room-card__name">{room.name}</h3>
      )}

      <div className="room-card__info">
        <h3>{room.name}</h3>
        {room.description && <p>{room.description}</p>}
      </div>

      <div className="room-card__meta">
        {room.roomType === "public" && room.totalRatings > 0 ? (
          <span className="room-card__rating">
            <StarRating value={room.averageRating} readOnly size={14} />
            <small>({room.totalRatings})</small>
          </span>
        ) : (
          <span className="room-card__participants">
            {room.participants.length} watching
          </span>
        )}
        <div className="room-card__avatars" aria-hidden>
          {room.participants.slice(0, 3).map((id) => (
            <span key={id} className="room-card__avatar-dot">
              {id.slice(-1).toUpperCase()}
            </span>
          ))}
        </div>
      </div>

      <div className="room-card__actions">
        <button className="btn btn--primary btn--sm" onClick={() => onJoin(room)}>
          {isHost ? "Enter Room" : "Join Now"}
        </button>
        {isHost && onDelete && (
          <button className="btn btn--danger btn--sm" onClick={() => onDelete(room)}>
            Delete
          </button>
        )}
      </div>
    </article>
  );
}
