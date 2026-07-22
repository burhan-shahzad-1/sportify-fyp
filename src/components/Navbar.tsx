import { useState, useRef, useEffect } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Avatar from "./Avatar";

export default function Navbar() {
  const { profile, user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const name = profile?.displayName || user?.displayName || "Player";

  return (
    <header className="navbar">
      <div className="navbar__inner">
        <NavLink to="/" className="navbar__brand">
          <span className="navbar__logo">S</span>
          <span className="navbar__wordmark">
            SPORTIFY
            <small>Live the game</small>
          </span>
        </NavLink>

        <nav className="navbar__links">
          <NavLink to="/" end>Lobby</NavLink>
          <NavLink to="/rooms">Rooms</NavLink>
          <NavLink to="/friends">Friends</NavLink>
        </nav>

        <div className="navbar__profile" ref={menuRef}>
          <button
            className="navbar__profile-btn"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <Avatar name={name} src={profile?.profilePicUrl} size={34} />
            <span className="navbar__profile-name">{name}</span>
          </button>
          {menuOpen && (
            <div className="navbar__menu card">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  navigate("/profile");
                }}
              >
                Manage account
              </button>
              <button className="navbar__menu-danger" onClick={() => logout()}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
