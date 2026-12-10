import { useState } from "react";
import type { Room } from "../types";

interface JoinRoomModalProps {
  room: Room;
  onConfirm: () => void;
  onClose: () => void;
}

/** Access-code gate for private rooms. */
export default function JoinRoomModal({ room, onConfirm, onClose }: JoinRoomModalProps) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().toUpperCase() === (room.roomCode ?? "").toUpperCase()) {
      onConfirm();
    } else {
      setError("Incorrect access code. Ask the host for the room code.");
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal card" onClick={(e) => e.stopPropagation()}>
        <h3>Private room</h3>
        <p className="modal__hint">
          “{room.name}” is private. Enter the 6-character access code to join.
        </p>
        <form onSubmit={submit}>
          <input
            className="input modal__code-input"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
              setError("");
            }}
            placeholder="e.g. KJ7RWP"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={6}
            autoFocus
          />
          {error && <p className="error-text">{error}</p>}
          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary">
              Join room
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
