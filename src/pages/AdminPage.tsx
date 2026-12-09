import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getYouTubeId } from "../services/contentService";
import { getAdminLibrary, publishEmbed, type AdminLibraryItem } from "../services/adminService";

export default function AdminPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<AdminLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState<"Football" | "Cricket">("Football");
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    getAdminLibrary()
      .then(setItems)
      .catch((err) => setError((err as Error).message || "Could not load the library."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await publishEmbed({ url: url.trim(), title: title.trim(), category });
      setTitle("");
      setUrl("");
      load();
    } catch (err) {
      setError((err as Error).message || "Could not publish that link.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <h1 className="page-title">Admin</h1>
      <p className="page-subtitle">
        You publish embedded match links. Club accounts browse these rooms and go live on their own.
      </p>

      {error && <p className="error-text">{error}</p>}

      {loading ? (
        <div className="center-fill" style={{ minHeight: 180 }}>
          <div className="spinner" />
        </div>
      ) : (
        <div className="admin-grid">
          {items.map(({ video, room }) => {
            const youtubeId = getYouTubeId(video);
            return (
              <article key={video.contentId} className="card admin-embed">
                <div className="admin-embed__frame">
                  {youtubeId ? (
                    <iframe
                      src={`https://www.youtube.com/embed/${youtubeId}?rel=0`}
                      title={video.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      allowFullScreen
                    />
                  ) : (
                    <div className="room-video__placeholder">
                      <p>No embed link</p>
                    </div>
                  )}
                </div>
                <div className="admin-embed__body">
                  <span className="chip chip--active">{video.category || "Match"}</span>
                  <h3>{video.title}</h3>
                  <p>YouTube embed from the official channel. The file stays on YouTube.</p>
                  {room && (
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => navigate(`/rooms/${room.roomId}`)}
                    >
                      Open room
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <form className="card admin-form" onSubmit={submit}>
        <h2>Add an embed</h2>
        <p>Paste a YouTube link for football or cricket. This publishes a public room. It does not go live.</p>
        <label className="label">Title</label>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <label className="label">YouTube link</label>
        <input
          className="input"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=…"
          required
        />
        <label className="label">Sport</label>
        <select
          className="select"
          value={category}
          onChange={(e) => setCategory(e.target.value as "Football" | "Cricket")}
        >
          <option value="Football">Football</option>
          <option value="Cricket">Cricket</option>
        </select>
        <button className="btn btn--primary" disabled={busy}>
          {busy ? "Publishing…" : "Publish embed"}
        </button>
      </form>
    </div>
  );
}
