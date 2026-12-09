import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { isApiConfigured } from "./lib/api";
import AppShell from "./components/AppShell";
import LoginPage from "./pages/LoginPage";
import LobbyPage from "./pages/LobbyPage";
import AdminPage from "./pages/AdminPage";
import RoomsPage from "./pages/RoomsPage";
import CreateRoomPage from "./pages/CreateRoomPage";
import RoomPage from "./pages/RoomPage";
import FriendsPage from "./pages/FriendsPage";
import ProfilePage from "./pages/ProfilePage";
import type { ReactNode } from "react";

function HomeGate() {
  const { profile, loading } = useAuth();
  if (loading) {
    return (
      <div className="center-fill">
        <div className="spinner" />
      </div>
    );
  }
  if (profile?.role === "admin") return <Navigate to="/admin" replace />;
  return <LobbyPage />;
}

function AdminGate() {
  const { profile, loading } = useAuth();
  if (loading) {
    return (
      <div className="center-fill">
        <div className="spinner" />
      </div>
    );
  }
  if (profile?.role !== "admin") return <Navigate to="/" replace />;
  return <AdminPage />;
}

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="center-fill">
        <div className="spinner" />
        <span>Loading Sportify…</span>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell>{children}</AppShell>;
}

export default function App() {
  const { user, loading } = useAuth();

  if (!isApiConfigured()) {
    return (
      <div className="center-fill" style={{ minHeight: "100vh", padding: 24 }}>
        <h1 style={{ fontSize: 24 }}>API setup needed</h1>
        <p style={{ maxWidth: 520, textAlign: "center", lineHeight: 1.7 }}>
          Create a <code>.env</code> file in the project root (copy{" "}
          <code>.env.example</code>) and set <code>VITE_API_URL</code> to your
          backend (default <code>http://localhost:3001</code>). Start the API
          with <code>cd server && npm run dev</code>, then restart{" "}
          <code>npm run dev</code>.
        </p>
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          loading ? (
            <div className="center-fill">
              <div className="spinner" />
            </div>
          ) : user ? (
            <Navigate to="/" replace />
          ) : (
            <LoginPage />
          )
        }
      />
      <Route path="/" element={<Protected><HomeGate /></Protected>} />
      <Route path="/admin" element={<Protected><AdminGate /></Protected>} />
      <Route path="/rooms" element={<Protected><RoomsPage /></Protected>} />
      <Route path="/rooms/new" element={<Protected><CreateRoomPage /></Protected>} />
      <Route path="/rooms/:roomId" element={<Protected><RoomPage /></Protected>} />
      <Route path="/friends" element={<Protected><FriendsPage /></Protected>} />
      <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
