/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { GoogleOAuthProvider, googleLogout } from "@react-oauth/google";
import { api, getToken, isApiConfigured, setToken } from "../lib/api";
import { disconnectSocket, getSocket } from "../lib/socket";
import type { AuthUser, UserProfile } from "../types";

interface AuthContextValue {
  user: AuthUser | null;
  profile: UserProfile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (name: string, email: string, password: string) => Promise<void>;
  signInGoogleWithCredential: (credential: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function profileToAuthUser(p: UserProfile): AuthUser {
  return {
    uid: p.uid,
    email: p.email,
    displayName: p.displayName,
    hasPassword: Boolean(p.hasPassword),
  };
}

function AuthCore({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((token: string, profileData: UserProfile) => {
    setToken(token);
    setProfile(profileData);
    setUser(profileToAuthUser(profileData));
    getSocket();
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setProfile(null);
      return;
    }
    const res = await api<{ user: UserProfile }>("/api/auth/me");
    setProfile(res.user);
    setUser(profileToAuthUser(res.user));
  }, []);

  useEffect(() => {
    if (!isApiConfigured()) {
      setLoading(false);
      return;
    }
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    refreshProfile()
      .then(() => getSocket())
      .catch(() => {
        setToken(null);
        setUser(null);
        setProfile(null);
        disconnectSocket();
      })
      .finally(() => setLoading(false));
  }, [refreshProfile]);

  const signInEmail = async (email: string, password: string) => {
    const res = await api<{ token: string; user: UserProfile }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    applySession(res.token, res.user);
  };

  const signUpEmail = async (name: string, email: string, password: string) => {
    const res = await api<{ token: string; user: UserProfile }>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
    applySession(res.token, res.user);
  };

  const signInGoogleWithCredential = async (credential: string) => {
    const res = await api<{ token: string; user: UserProfile }>("/api/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential }),
    });
    applySession(res.token, res.user);
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    await api("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    await refreshProfile();
  };

  const logout = async () => {
    try {
      googleLogout();
    } catch {
      /* Google provider may be unavailable */
    }
    setToken(null);
    setUser(null);
    setProfile(null);
    disconnectSocket();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        refreshProfile,
        signInEmail,
        signUpEmail,
        signInGoogleWithCredential,
        changePassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

  if (!clientId) {
    return <AuthCore>{children}</AuthCore>;
  }

  return (
    <GoogleOAuthProvider clientId={clientId}>
      <AuthCore>{children}</AuthCore>
    </GoogleOAuthProvider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
