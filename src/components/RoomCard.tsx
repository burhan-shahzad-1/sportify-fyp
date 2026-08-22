import type { Room } from "../types";
import StarRating from "./StarRating";

interface RoomCardProps {
  room: Room;
  isHost: boolean;
  onJoin: (room: Room) => void;
  onDelete?: (room: Room) => void;
}

export default function RoomCard({ room, isHost, onJoin, onDelete }: RoomCardProps) {
  return (
    <div className="card card--hover room-card fade-up">
      <div className="room-card__top">
        <span className={`badge badge--${room.roomType}`}>
          {room.roomType === "private" && "🔒 "}
          {room.roomType === "rival" && "⚔ "}
          {room.roomType}
        </span>
        {isHost && <span className="room-card__host-tag">HOST</span>}
        {room.streamMode === "live" && (
          <span className="badge badge--live">LIVE</span>
        )}
      </div>

      <h3 className="room-card__name">{room.name}</h3>
      {room.description && (
        <p className="room-card__desc">{room.description}</p>
      )}

      {(room.team1Name || room.team2Name) && (
        <div className="room-card__match">
          <span>{room.team1Name || "TBD"}</span>
          <em>vs</em>
          <span>{room.team2Name || "TBD"}</span>
        </div>
      )}

      <div className="room-card__meta">
        {room.roomType === "public" && room.totalRatings > 0 ? (
          <span className="room-card__rating">
            <StarRating value={room.averageRating} readOnly size={14} />
            <small>({room.totalRatings})</small>
          </span>
        ) : (
          <span />
        )}
        <span className="room-card__participants">
          {room.participants.length}{" "}
          {room.participants.length === 1 ? "member" : "members"}
        </span>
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
    </div>
  );
}
