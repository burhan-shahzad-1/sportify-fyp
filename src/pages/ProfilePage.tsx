import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { updateUserProfile } from "../services/userService";
import { getTeams } from "../services/contentService";
import { isAllowedSport } from "../lib/sports";
import type { Team, UserProfile } from "../types";
import Avatar from "../components/Avatar";

export default function ProfilePage() {
  const { profile } = useAuth();
  if (!profile) {
    return (
      <div className="center-fill">
        <div className="spinner" />
      </div>
    );
  }
  // Key by uid so the form re-initializes if the account changes
  return <ProfileContent key={profile.uid} profile={profile} />;
}

function ProfileContent({ profile }: { profile: UserProfile }) {
  const { user, refreshProfile, changePassword } = useAuth();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [favorites, setFavorites] = useState<string[]>(profile.favoriteTeams);
  const [teams, setTeams] = useState<Team[]>([]);
  const [saveMsg, setSaveMsg] = useState("");
  const [saveErr, setSaveErr] = useState("");
  const [saving, setSaving] = useState(false);

  // Profile picture
  const fileRef = useRef<HTMLInputElement>(null);
  const [picBusy, setPicBusy] = useState(false);
  const [picErr, setPicErr] = useState("");

  const setPhoto = async (url: string) => {
    setPicErr("");
    setPicBusy(true);
    try {
      await updateUserProfile(user!.uid, { profilePicUrl: url });
      await refreshProfile();
    } catch (err) {
      setPicErr((err as Error).message ?? "Could not update the photo.");
    } finally {
      setPicBusy(false);
    }
  };

  const onPickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setPicErr("Please choose an image file.");
      return;
    }
    let dataUrl: string;
    try {
      dataUrl = await imageToDataUrl(file, 256);
    } catch {
      setPicErr("That image could not be read. Try a JPG or PNG.");
      return;
    }
    await setPhoto(dataUrl);
  };

  const removePhoto = () => setPhoto("");

  // Password change
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const isEmailProvider = useMemo(
    () => Boolean(user?.hasPassword),
    [user]
  );

  useEffect(() => {
    getTeams().then(setTeams).catch(console.error);
  }, []);

  const teamsBySport = useMemo(() => {
    const map = new Map<string, Team[]>();
    for (const t of teams) {
      if (!isAllowedSport(t.sport)) continue;
      const key = t.sport || "Other";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    return map;
  }, [teams]);

  const toggleFavorite = (teamName: string) => {
    setFavorites((prev) =>
      prev.includes(teamName)
        ? prev.filter((t) => t !== teamName)
        : [...prev, teamName]
    );
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMsg("");
    setSaveErr("");
    setSaving(true);
    try {
      await updateUserProfile(user!.uid, {
        displayName: displayName.trim(),
        bio: bio.trim(),
        favoriteTeams: favorites,
      });
      await refreshProfile();
      setSaveMsg("Profile updated.");
    } catch (err) {
      setSaveErr((err as Error).message ?? "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg("");
    setPwErr("");
    if (newPw !== confirmPw) {
      setPwErr("New passwords don't match.");
      return;
    }
    if (newPw.length < 6) {
      setPwErr("New password must be at least 6 characters.");
      return;
    }
    setPwBusy(true);
    try {
      await changePassword(currentPw, newPw);
      setPwMsg("Password changed successfully.");
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (err) {
      const code = (err as { code?: string })?.code;
      setPwErr(
        code === "auth/invalid-credential" || code === "auth/wrong-password"
          ? "Current password is incorrect."
          : ((err as Error).message ?? "Failed to change password.")
      );
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="page page--narrow">
      <div className="profile-head fade-up">
        <div className="profile-head__pic">
          <button
            type="button"
            className="profile-head__pic-btn"
            onClick={() => fileRef.current?.click()}
            disabled={picBusy}
            title="Change profile picture"
            aria-label="Change profile picture"
          >
            <Avatar
              name={profile?.displayName || "Player"}
              src={profile?.profilePicUrl}
              size={96}
            />
            <span className="profile-head__pic-badge" aria-hidden>
              {picBusy ? "…" : "✎"}
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={onPickPhoto}
          />
        </div>
        <div className="profile-head__text">
          <div className="profile-head__id">
            <h1 className="page-title">{profile?.displayName || "Player"}</h1>
            <p className="profile-head__email">{profile?.email}</p>
          </div>
          {profile.bio && <p className="profile-head__bio">{profile.bio}</p>}
          {picErr && <p className="error-text">{picErr}</p>}
        </div>
        <div className="profile-head__pic-actions">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => fileRef.current?.click()}
              disabled={picBusy}
            >
              {profile.profilePicUrl ? "Change photo" : "Upload photo"}
            </button>
            {profile.profilePicUrl && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={removePhoto}
                disabled={picBusy}
              >
                Remove
              </button>
            )}
        </div>
      </div>

      {/* Account details */}
      <form className="card profile-card fade-up" onSubmit={save}>
        <h3>Account details</h3>
        <div>
          <label className="label">Display name</label>
          <input
            className="input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="label">Bio</label>
          <textarea
            className="textarea"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell people which teams you bleed for…"
          />
        </div>

        <div>
          <label className="label">Favorite teams</label>
          {teams.length === 0 ? (
            <p style={{ color: "var(--text-3)", fontSize: 13 }}>
              No teams available yet.
            </p>
          ) : (
            [...teamsBySport.entries()].map(([sport, sportTeams]) => (
              <div key={sport} className="profile-teams__sport">
                <h4>{sport}</h4>
                <div className="profile-teams__chips">
                  {sportTeams.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`chip ${favorites.includes(t.name) ? "chip--active" : ""}`}
                      onClick={() => toggleFavorite(t.name)}
                    >
                      {favorites.includes(t.name) ? "★ " : ""}
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {saveMsg && <p className="success-text">{saveMsg}</p>}
        {saveErr && <p className="error-text">{saveErr}</p>}

        <div className="profile-card__actions">
          <button className="btn btn--primary" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>

      {/* Password */}
      {isEmailProvider && (
        <form className="card profile-card fade-up" onSubmit={submitPassword}>
          <h3>Change password</h3>
          <div>
            <label className="label">Current password</label>
            <input
              className="input"
              type="password"
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              required
            />
          </div>
          <div className="profile-card__row">
            <div>
              <label className="label">New password</label>
              <input
                className="input"
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                required
                minLength={6}
              />
            </div>
            <div>
              <label className="label">Confirm new password</label>
              <input
                className="input"
                type="password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                required
              />
            </div>
          </div>

          {pwMsg && <p className="success-text">{pwMsg}</p>}
          {pwErr && <p className="error-text">{pwErr}</p>}

          <div className="profile-card__actions">
            <button className="btn btn--primary" disabled={pwBusy}>
              {pwBusy ? "Updating…" : "Update password"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/** Crop the image to a centred square, scale it to `size` px and return a JPEG data URL. */
function imageToDataUrl(file: File, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - side) / 2;
      const sy = (img.naturalHeight - side) / 2;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) return reject(new Error("no canvas"));
      ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}
