import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  subscribeToFriendships,
  acceptFriendRequest,
  declineFriendRequest,
  removeFriend,
  sendFriendRequest,
} from "../services/friendService";
import { getUserProfiles, searchUsers } from "../services/userService";
import type { Friendship, UserProfile } from "../types";
import Avatar from "../components/Avatar";

type Tab = "friends" | "requests" | "find";

export default function FriendsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("friends");
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [profiles, setProfiles] = useState<Record<string, UserProfile>>({});
  const [loading, setLoading] = useState(true);

  // Find friends state
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [sentTo, setSentTo] = useState<Set<string>>(new Set());

  useEffect(() => {
    const unsub = subscribeToFriendships(user!.uid, (f) => {
      setFriendships(f);
      setLoading(false);
    });
    return unsub;
  }, [user]);

  // Load profiles for everyone in my friendships
  useEffect(() => {
    const ids = [
      ...new Set(
        friendships
          .flatMap((f) => [f.user1Id, f.user2Id])
          .filter((id) => id !== user!.uid && !profiles[id])
      ),
    ];
    if (ids.length === 0) return;
    getUserProfiles(ids).then((ps) => {
      setProfiles((prev) => {
        const next = { ...prev };
        for (const p of ps) next[p.uid] = p;
        return next;
      });
    });
  }, [friendships, user, profiles]);

  const accepted = useMemo(
    () => friendships.filter((f) => f.status === "accepted"),
    [friendships]
  );
  const incoming = useMemo(
    () =>
      friendships.filter(
        (f) => f.status === "pending" && f.user2Id === user!.uid
      ),
    [friendships, user]
  );
  const outgoing = useMemo(
    () =>
      friendships.filter(
        (f) => f.status === "pending" && f.user1Id === user!.uid
      ),
    [friendships, user]
  );

  const otherId = (f: Friendship) =>
    f.user1Id === user!.uid ? f.user2Id : f.user1Id;

  const relationWith = (uid: string) =>
    friendships.find((f) => f.user1Id === uid || f.user2Id === uid);

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      setResults(await searchUsers(query, user!.uid));
      setSearched(true);
    } finally {
      setSearching(false);
    }
  };

  const addFriend = async (target: UserProfile) => {
    await sendFriendRequest(user!.uid, target.uid);
    setSentTo((prev) => new Set(prev).add(target.uid));
  };

  return (
    <div className="page page--narrow">
      <h1 className="page-title">Friends</h1>
      <p className="page-subtitle">
        Build your crew — watch and chat together.
      </p>

      <div className="tabs">
        <button
          className={tab === "friends" ? "tab tab--active" : "tab"}
          onClick={() => setTab("friends")}
        >
          My friends {accepted.length > 0 && <span className="tab__count">{accepted.length}</span>}
        </button>
        <button
          className={tab === "requests" ? "tab tab--active" : "tab"}
          onClick={() => setTab("requests")}
        >
          Requests{" "}
          {incoming.length > 0 && (
            <span className="tab__count tab__count--alert">{incoming.length}</span>
          )}
        </button>
        <button
          className={tab === "find" ? "tab tab--active" : "tab"}
          onClick={() => setTab("find")}
        >
          Find friends
        </button>
      </div>

      {loading ? (
        <div className="center-fill" style={{ minHeight: 200 }}>
          <div className="spinner" />
        </div>
      ) : (
        <>
          {tab === "friends" && (
            <div className="friend-list fade-up">
              {accepted.length === 0 ? (
                <div className="empty-state card">
                  <h3>No friends yet</h3>
                  <p>Head to “Find friends” and send your first request.</p>
                </div>
              ) : (
                accepted.map((f) => {
                  const p = profiles[otherId(f)];
                  return (
                    <div key={f.friendshipId} className="card friend-row">
                      <Avatar name={p?.displayName ?? "Player"} src={p?.profilePicUrl} size={42} />
                      <div className="friend-row__info">
                        <strong>{p?.displayName ?? "Loading…"}</strong>
                        <small>{p?.email}</small>
                      </div>
                      <button
                        className="btn btn--danger btn--sm"
                        onClick={() => {
                          if (window.confirm(`Remove ${p?.displayName ?? "this friend"}?`)) {
                            removeFriend(f.friendshipId);
                          }
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === "requests" && (
            <div className="friend-list fade-up">
              {incoming.length === 0 && outgoing.length === 0 ? (
                <div className="empty-state card">
                  <h3>No pending requests</h3>
                  <p>Requests you send or receive will show up here.</p>
                </div>
              ) : (
                <>
                  {incoming.map((f) => {
                    const p = profiles[f.user1Id];
                    return (
                      <div key={f.friendshipId} className="card friend-row">
                        <Avatar name={p?.displayName ?? "Player"} src={p?.profilePicUrl} size={42} />
                        <div className="friend-row__info">
                          <strong>{p?.displayName ?? "Loading…"}</strong>
                          <small>wants to be your friend</small>
                        </div>
                        <div className="friend-row__actions">
                          <button
                            className="btn btn--primary btn--sm"
                            onClick={() => acceptFriendRequest(f.friendshipId)}
                          >
                            Accept
                          </button>
                          <button
                            className="btn btn--ghost btn--sm"
                            onClick={() => declineFriendRequest(f.friendshipId)}
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {outgoing.map((f) => {
                    const p = profiles[f.user2Id];
                    return (
                      <div key={f.friendshipId} className="card friend-row friend-row--muted">
                        <Avatar name={p?.displayName ?? "Player"} src={p?.profilePicUrl} size={42} />
                        <div className="friend-row__info">
                          <strong>{p?.displayName ?? "Loading…"}</strong>
                          <small>request sent — waiting for a reply</small>
                        </div>
                        <button
                          className="btn btn--ghost btn--sm"
                          onClick={() => declineFriendRequest(f.friendshipId)}
                        >
                          Cancel
                        </button>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          )}

          {tab === "find" && (
            <div className="fade-up">
              <form className="find-bar" onSubmit={runSearch}>
                <input
                  className="input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by name or email…"
                />
                <button className="btn btn--primary" disabled={searching}>
                  {searching ? "Searching…" : "Search"}
                </button>
              </form>

              <div className="friend-list">
                {searched && results.length === 0 && (
                  <div className="empty-state card">
                    <h3>No users found</h3>
                    <p>Try a different name or email.</p>
                  </div>
                )}
                {results.map((p) => {
                  const rel = relationWith(p.uid);
                  const justSent = sentTo.has(p.uid);
                  return (
                    <div key={p.uid} className="card friend-row">
                      <Avatar name={p.displayName} src={p.profilePicUrl} size={42} />
                      <div className="friend-row__info">
                        <strong>{p.displayName}</strong>
                        <small>{p.email}</small>
                      </div>
                      {rel?.status === "accepted" ? (
                        <span className="friend-row__status">✓ Friends</span>
                      ) : rel?.status === "pending" || justSent ? (
                        <span className="friend-row__status">Request pending</span>
                      ) : (
                        <button
                          className="btn btn--primary btn--sm"
                          onClick={() => addFriend(p)}
                        >
                          Add friend
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
