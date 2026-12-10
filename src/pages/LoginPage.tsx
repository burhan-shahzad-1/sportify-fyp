import loginBg from "../assets/login-stadium.jpg";
import stagePic from "../assets/cricket-ground.jpg";
import { useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";
import { useThemeMode } from "../lib/theme";

function friendlyAuthError(e: unknown): string {
  const msg = (e as Error)?.message ?? "";
  if (/invalid email or password/i.test(msg)) return "Invalid email or password.";
  if (/already exists/i.test(msg)) return "An account with this email already exists.";
  if (/at least 6/i.test(msg)) return "Password should be at least 6 characters.";
  if (/valid email/i.test(msg)) return "Please enter a valid email address.";
  if (/cancelled|popup/i.test(msg)) return "Google sign-in was cancelled.";
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return "Can't reach the API. Make sure the server is running on http://localhost:3001.";
  }
  if (/not configured/i.test(msg)) {
    return "Google sign-in is not configured. Set VITE_GOOGLE_CLIENT_ID and GOOGLE_CLIENT_ID.";
  }
  return msg || "Something went wrong. Please try again.";
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.1z" />
      <path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.8l7.8-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

export default function LoginPage() {
  const { signInEmail, signUpEmail, signInGoogleWithCredential } = useAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
  const themeMode = useThemeMode();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (isSignUp) {
        await signUpEmail(name.trim(), email.trim(), password);
      } else {
        await signInEmail(email.trim(), password);
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <section className="login__stage" aria-hidden>
        <div className="login__stage-top">
          <span className="brand-text">Sportify</span>
        </div>
        <div>
          <h1 className="login__headline">
            <span><b>Same match.</b></span>
            <span><b>Same second.</b></span>
            <span><b>Your crew.</b></span>
          </h1>
          <p className="login__stage-copy">
            Open a room, invite your friends and watch in sync, with chat and cameras next to the
            match.
          </p>
          <img className="login__stage-pic" src={stagePic} alt="Cricket ground" />
        </div>
      </section>

      <div className="login__side" style={{ backgroundImage: `url(${loginBg})` }}>
      <ThemeToggle className="shell__icon-btn login__theme" />
      <div className="login__panel">
        <div className="login__brand-block">
          <span className="login__logo">S</span>
          <h1 className="brand-text">Sportify</h1>
          <p>Live the game.</p>
        </div>

        <h2>{isSignUp ? "Create your account" : "Welcome back"}</h2>
        <p className="login__sub">
          {isSignUp ? "It takes less than a minute." : "Sign in to get back to your rooms."}
        </p>

        <form onSubmit={submit} className="login__form">
          {isSignUp && (
            <div>
              <label className="label">Display name</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ali"
                required
              />
            </div>
          )}
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="demo@sportify.app"
              required
            />
          </div>
          <div>
            <label className="label">Password</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={6}
            />
          </div>

          {error && <p className="error-text">{error}</p>}

          <button className="btn btn--primary login__submit" disabled={busy}>
            {busy ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}
          </button>
        </form>

        <div className="login__divider">
          <span>or</span>
        </div>

        {googleClientId ? (
          <div className="login__google-wrap">
            <GoogleLogin
              key={themeMode}
              onSuccess={async (res) => {
                setError("");
                try {
                  if (!res.credential) throw new Error("Google sign-in failed.");
                  await signInGoogleWithCredential(res.credential);
                } catch (err) {
                  setError(friendlyAuthError(err));
                }
              }}
              onError={() => setError("Google sign-in was cancelled.")}
              theme={themeMode === "dark" ? "filled_black" : "outline"}
              size="large"
              width={360}
              text="continue_with"
              shape="rectangular"
            />
          </div>
        ) : (
          <button
            type="button"
            className="btn btn--ghost login__google"
            onClick={() =>
              setError("Set VITE_GOOGLE_CLIENT_ID in .env to enable Google sign-in.")
            }
          >
            <GoogleMark />
            Continue with Google
          </button>
        )}

        <p className="login__toggle">
          {isSignUp ? "Already have an account?" : "New to Sportify?"}{" "}
          <button
            type="button"
            onClick={() => {
              setIsSignUp((s) => !s);
              setError("");
            }}
          >
            {isSignUp ? "Sign in" : "Create an account"}
          </button>
        </p>
      </div>
      </div>
    </div>
  );
}
