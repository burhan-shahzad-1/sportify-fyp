import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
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
import Icon from "../components/Icon";
import { confirmDialog } from "../components/ConfirmDialog";

type Tab = "friends" | "requests" | "find";

function timeAgo(date?: Date | string | null) {
  if (!date) return "";
  const t = new Date(date).getTime();
  if (Number.isNaN(t)) return "";
  const mins = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export default function FriendsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const [tab, setTab] = useState<Tab>(
    tabParam === "requests" || tabParam === "find" ? tabParam : "friends"
  );

  useEffect(() => {
    if (tabParam === "requests" || tabParam === "find") setTab(tabParam);
    else setTab("friends");
  }, [tabParam]);

  const selectTab = (next: Tab) => {
    setTab(next);
    if (next === "friends") setSearchParams({});
    else setSearchParams({ tab: next });
  };

  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [profiles, setProfiles] = useState<Record<string, UserProfile>>({});
  const [loading, setLoading] = useState(true);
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
    () => friendships.filter((f) => f.status === "pending" && f.user2Id === user!.uid),
    [friendships, user]
  );
  const outgoing = useMemo(
    () => friendships.filter((f) => f.status === "pending" && f.user1Id === user!.uid),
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

  const title =
    tab === "requests" ? "Notifications" : tab === "find" ? "Find friends" : "Friends";
  const subtitle =
    tab === "requests"
      ? "Friend requests and alerts for your crew."
      : tab === "find"
        ? "Search players and send a request."
        : "Build your crew — watch and chat together.";

  return (
    <div className="page page--narrow friends-page">
      <header className="friends-hero fade-up">
        <div>
          <p className="friends-hero__eyebrow">
            {tab === "requests" ? "Inbox" : "Social"}
          </p>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        <div className="friends-hero__stats">
          <div>
            <strong>{accepted.length}</strong>
            <span>Friends</span>
          </div>
          <div>
            <strong>{incoming.length}</strong>
            <span>Requests</span>
          </div>
        </div>
      </header>

      <div className="tabs">
        <button
          className={tab === "friends" ? "tab tab--active" : "tab"}
          onClick={() => selectTab("friends")}
        >
          My friends{" "}
          {accepted.length > 0 && <span className="tab__count">{accepted.length}</span>}
        </button>
        <button
          className={tab === "requests" ? "tab tab--active" : "tab"}
          onClick={() => selectTab("requests")}
        >
          Notifications{" "}
          {incoming.length > 0 && (
            <span className="tab__count tab__count--alert">{incoming.length}</span>
          )}
        </button>
        <button
          className={tab === "find" ? "tab tab--active" : "tab"}
          onClick={() => selectTab("find")}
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
                <div className="empty-state card friends-empty">
                  <span className="friends-empty__icon"><Icon name="users" size={22} /></span>
                  <h3>No friends yet</h3>
                  <p>Find players and send your first request.</p>
                  <button className="btn btn--primary btn--sm" onClick={() => selectTab("find")}>
                    Find friends
                  </button>
                </div>
              ) : (
                accepted.map((f) => {
                  const p = profiles[otherId(f)];
                  return (
                    <div key={f.friendshipId} className="card friend-row friend-row--rich">
                      <div className="friend-row__avatar-wrap">
                        <Avatar
                          name={p?.displayName ?? "Player"}
                          src={p?.profilePicUrl}
                          size={48}
                        />
                        <i className="friend-row__online" aria-hidden />
                      </div>
                      <div className="friend-row__info">
                        <strong>{p?.displayName ?? "Loading…"}</strong>
                        <small>{p?.bio || p?.email || "Sportify player"}</small>
                      </div>
                      <span className="friend-row__chip">Friend</span>
                      <button
                        className="btn btn--ghost btn--sm"
                        onClick={async () => {
                          if (
                            await confirmDialog({
                              title: "Remove friend?",
                              message: `${p?.displayName ?? "This player"} will be removed from your friends. You can add them again later.`,
                              confirmLabel: "Remove",
                            })
                          ) {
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
            <div className="notif-stack fade-up">
              {incoming.length === 0 && outgoing.length === 0 ? (
                <div className="empty-state card friends-empty">
                  <span className="friends-empty__icon"><Icon name="bell" size={22} /></span>
                  <h3>You’re all caught up</h3>
                  <p>New friend requests will show up here.</p>
                </div>
              ) : (
                <>
                  {incoming.length > 0 && (
                    <section className="notif-section">
                      <h3>Incoming requests</h3>
                      {incoming.map((f) => {
                        const p = profiles[f.user1Id];
                        return (
                          <div key={f.friendshipId} className="card notif-card">
                            <div className="notif-card__accent" />
                            <Avatar
                              name={p?.displayName ?? "Player"}
                              src={p?.profilePicUrl}
                              size={48}
                            />
                            <div className="friend-row__info">
                              <strong>{p?.displayName ?? "Loading…"}</strong>
                              <small>wants to be your friend</small>
                              <em className="notif-card__time">{timeAgo(f.createdAt)}</em>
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
                    </section>
                  )}

                  {outgoing.length > 0 && (
                    <section className="notif-section">
                      <h3>Sent · waiting</h3>
                      {outgoing.map((f) => {
                        const p = profiles[f.user2Id];
                        return (
                          <div
                            key={f.friendshipId}
                            className="card notif-card notif-card--muted"
                          >
                            <Avatar
                              name={p?.displayName ?? "Player"}
                              src={p?.profilePicUrl}
                              size={48}
                            />
                            <div className="friend-row__info">
                              <strong>{p?.displayName ?? "Loading…"}</strong>
                              <small>Request pending</small>
                              <em className="notif-card__time">{timeAgo(f.createdAt)}</em>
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
                    </section>
                  )}
                </>
              )}
            </div>
          )}

          {tab === "find" && (
            <div className="fade-up">
              <form className="find-bar find-bar--rich card" onSubmit={runSearch}>
                <span aria-hidden><Icon name="search" /></span>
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
                  <div className="empty-state card friends-empty">
                    <h3>No users found</h3>
                    <p>Try a different name or email.</p>
                  </div>
                )}
                {!searched && (
                  <p className="friends-hint">
                    Tip: try <strong>aisha</strong>, <strong>zoha</strong>, or{" "}
                    <strong>ali</strong> with the demo seed data.
                  </p>
                )}
                {results.map((p) => {
                  const rel = relationWith(p.uid);
                  const justSent = sentTo.has(p.uid);
                  return (
                    <div key={p.uid} className="card friend-row friend-row--rich">
                      <Avatar name={p.displayName} src={p.profilePicUrl} size={48} />
                      <div className="friend-row__info">
                        <strong>{p.displayName}</strong>
                        <small>{p.email}</small>
                      </div>
                      {rel?.status === "accepted" ? (
                        <span className="friend-row__chip"><Icon name="check" size={13} strokeWidth={2.6} /> Friends</span>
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
