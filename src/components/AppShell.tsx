import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { subscribeToFriendships } from "../services/friendService";
import type { Friendship } from "../types";
import Avatar from "./Avatar";
import Icon from "./Icon";
import ThemeToggle from "./ThemeToggle";

export default function AppShell({ children }: { children: ReactNode }) {
  const { profile, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [search, setSearch] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const name = profile?.displayName || user?.displayName || "Player";
  const params = new URLSearchParams(location.search);

  useEffect(() => {
    if (!user) return;
    return subscribeToFriendships(user.uid, setFriendships);
  }, [user]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const incoming = useMemo(
    () => friendships.filter((f) => f.status === "pending" && f.user2Id === user?.uid),
    [friendships, user]
  );

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    navigate(`/rooms?q=${encodeURIComponent(q)}`);
    setSearch("");
  };

  const linkClass = (active: boolean) =>
    `shell__link${active ? " shell__link--active" : ""}`;

  return (
    <div className="shell">
      {mobileNav && (
        <button
          type="button"
          className="shell__scrim"
          aria-label="Close menu"
          onClick={() => setMobileNav(false)}
        />
      )}

      <aside className={`shell__sidebar ${mobileNav ? "shell__sidebar--open" : ""}`}>
        <NavLink to="/" className="shell__brand" onClick={() => setMobileNav(false)}>
          <span className="shell__logo">S</span>
          <span className="shell__wordmark">
            <span className="brand-text">Sportify</span>
            <small>Live the game</small>
          </span>
        </NavLink>

        <nav className="shell__nav">
          {profile?.role === "admin" && (
            <NavLink
              to="/admin"
              className={({ isActive }) => linkClass(isActive)}
              onClick={() => setMobileNav(false)}
            >
              <span className="shell__icon"><Icon name="shield" /></span>
              Admin
            </NavLink>
          )}
          <NavLink
            to="/"
            end
            className={({ isActive }) => linkClass(isActive)}
            onClick={() => setMobileNav(false)}
          >
            <span className="shell__icon"><Icon name="home" /></span>
            Lobby
          </NavLink>
          <NavLink
            to="/rooms?mine=1"
            className={() =>
              linkClass(location.pathname === "/rooms" && params.get("mine") === "1")
            }
            onClick={() => setMobileNav(false)}
          >
            <span className="shell__icon"><Icon name="broadcast" /></span>
            My Rooms
          </NavLink>
          <NavLink
            to="/rooms"
            className={() =>
              linkClass(location.pathname === "/rooms" && params.get("mine") !== "1")
            }
            onClick={() => setMobileNav(false)}
          >
            <span className="shell__icon"><Icon name="grid" /></span>
            Browse Rooms
          </NavLink>
          <NavLink
            to="/friends"
            className={() =>
              linkClass(location.pathname === "/friends" && params.get("tab") !== "requests")
            }
            onClick={() => setMobileNav(false)}
          >
            <span className="shell__icon"><Icon name="users" /></span>
            Friends
          </NavLink>
          <NavLink
            to="/friends?tab=requests"
            className={() =>
              linkClass(location.pathname === "/friends" && params.get("tab") === "requests")
            }
            onClick={() => setMobileNav(false)}
          >
            <span className="shell__icon"><Icon name="bell" /></span>
            Notifications
            {incoming.length > 0 && <span className="shell__badge">{incoming.length}</span>}
          </NavLink>
          <NavLink
            to="/profile"
            className={({ isActive }) => linkClass(isActive)}
            onClick={() => setMobileNav(false)}
          >
            <span className="shell__icon"><Icon name="settings" /></span>
            Settings
          </NavLink>
        </nav>

        <div className="shell__promo">
          <p>Match on?</p>
          <span>Start a room and share your screen or camera with friends.</span>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => {
              setMobileNav(false);
              navigate("/rooms/new?live=1");
            }}
          >
            <Icon name="broadcast" size={15} /> Go live
          </button>
        </div>

        <div className="shell__user">
          <Avatar name={name} src={profile?.profilePicUrl} size={38} />
          <div>
            <strong>{name}</strong>
            <small>
              <i className="shell__online" /> Online
            </small>
          </div>
        </div>
      </aside>

      <div className="shell__main">
        <header className="shell__top">
          <button
            type="button"
            className="shell__menu-btn"
            aria-label="Open navigation"
            onClick={() => setMobileNav(true)}
          >
            <Icon name="menu" size={20} />
          </button>

          <form className="shell__search" onSubmit={onSearch}>
            <Icon name="search" size={17} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rooms, teams or friends…"
            />
          </form>

          <div className="shell__top-actions">
            <ThemeToggle />
            <div className="shell__notif" ref={notifRef}>
              <button
                type="button"
                className="shell__icon-btn"
                aria-label="Notifications"
                onClick={() => setNotifOpen((o) => !o)}
              >
                <Icon name="bell" />
                {incoming.length > 0 && <i className="shell__dot" />}
              </button>
              {notifOpen && (
                <div className="shell__dropdown card">
                  <h4>Notifications</h4>
                  {incoming.length === 0 ? (
                    <p className="shell__dropdown-empty">You’re all caught up.</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate("/friends?tab=requests");
                      }}
                    >
                      {incoming.length} friend request{incoming.length === 1 ? "" : "s"} waiting
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="shell__profile" ref={menuRef}>
              <button
                type="button"
                className="shell__profile-btn"
                onClick={() => setMenuOpen((o) => !o)}
              >
                <Avatar name={name} src={profile?.profilePicUrl} size={34} />
                <span>{name}</span>
                <em><Icon name="chevron" size={14} /></em>
              </button>
              {menuOpen && (
                <div className="shell__dropdown card">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/profile");
                    }}
                  >
                    Manage account
                  </button>
                  <button
                    type="button"
                    className="shell__dropdown-danger"
                    onClick={() => logout()}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="shell__content">{children}</div>
      </div>

      <nav className="shell__tabbar" aria-label="Primary">
        <NavLink
          to="/"
          end
          className={({ isActive }) => `shell__tab${isActive ? " shell__tab--active" : ""}`}
        >
          <span><Icon name="home" size={20} /></span>
          Lobby
        </NavLink>
        <NavLink
          to="/rooms"
          className={() =>
            `shell__tab${location.pathname.startsWith("/rooms") ? " shell__tab--active" : ""}`
          }
        >
          <span><Icon name="grid" size={20} /></span>
          Rooms
        </NavLink>
        <NavLink
          to="/friends"
          className={() =>
            `shell__tab${location.pathname === "/friends" ? " shell__tab--active" : ""}`
          }
        >
          <span><Icon name="users" size={20} /></span>
          Friends
          {incoming.length > 0 && <i className="shell__tab-badge">{incoming.length}</i>}
        </NavLink>
        <NavLink
          to="/profile"
          className={({ isActive }) => `shell__tab${isActive ? " shell__tab--active" : ""}`}
        >
          <span><Icon name="user" size={20} /></span>
          Profile
        </NavLink>
      </nav>
    </div>
  );
}
