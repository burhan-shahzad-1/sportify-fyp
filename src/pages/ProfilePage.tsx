import { useEffect, useMemo, useState } from "react";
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
        <Avatar
          name={profile?.displayName || "Player"}
          src={profile?.profilePicUrl}
          size={72}
        />
        <div>
          <h1 className="page-title">{profile?.displayName || "Player"}</h1>
          <p className="page-subtitle" style={{ marginBottom: 0 }}>
            {profile?.email}
          </p>
          {profile.bio && <p>{profile.bio}</p>}
          {profile.favoriteTeams.length > 0 && (
            <div className="profile-teams__chips">
              {profile.favoriteTeams.map((team) => (
                <span key={team} className="chip">{team}</span>
              ))}
            </div>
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
