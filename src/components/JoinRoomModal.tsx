import { useState } from "react";
import type { Room } from "../types";

interface JoinRoomModalProps {
  /** The private room being joined; leave out for "join with a code". */
  room?: Room | null;
  /** Checks the code with the server; throw to show the error. */
  onSubmit: (code: string) => Promise<void>;
  onClose: () => void;
}

/** Access-code gate for private rooms. */
export default function JoinRoomModal({ room, onSubmit, onClose }: JoinRoomModalProps) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) {
      setError("Room codes are 6 letters or numbers.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmit(code);
    } catch (err) {
      setError((err as Error).message || "Could not join. Check the code with the host.");
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal card" onClick={(e) => e.stopPropagation()}>
        <h3>{room ? "Private room" : "Join with a code"}</h3>
        <p className="modal__hint">
          {room
            ? `“${room.name}” is private. Enter the 6-character access code to join.`
            : "Enter the 6-character code the host shared with you."}
        </p>
        <form onSubmit={submit}>
          <input
            className="input modal__code-input"
            value={code}
            onChange={(e) => {
              // Upper-case, drop spaces/symbols; keep the last 6 so pasting "Code: AB12CD" works.
              setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(-6));
              setError("");
            }}
            placeholder="e.g. KJ7RWP"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            autoFocus
          />
          {error && <p className="error-text">{error}</p>}
          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={busy}>
              {busy ? "Joining…" : "Join room"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
