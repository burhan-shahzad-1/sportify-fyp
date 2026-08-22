import { useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import { useAuth } from "../context/AuthContext";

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
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return "Cannot reach the API. Start the backend with npm run dev:server (http://localhost:3001).";
  }
  return msg || "Something went wrong. Please try again.";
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
      <div className="login__glow" aria-hidden />
      <div className="login__panel fade-up">
        <div className="login__brand-block">
          <span className="login__logo">S</span>
          <h1 className="brand-text">Sportify</h1>
          <p>Live the game.</p>
        </div>

        <h2>{isSignUp ? "Create your account" : "Welcome back"}</h2>
        <p className="login__sub">
          {isSignUp ? "Join the arena in seconds." : "Sign in to jump back into the action."}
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
              theme="filled_black"
              size="large"
              width={360}
              text="continue_with"
              shape="pill"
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
  );
}
