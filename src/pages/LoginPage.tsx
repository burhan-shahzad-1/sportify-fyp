import { useState } from "react";
import { useAuth } from "../context/AuthContext";

function friendlyAuthError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists.";
    case "auth/weak-password":
      return "Password should be at least 6 characters.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/popup-closed-by-user":
      return "Google sign-in was cancelled.";
    default:
      return (e as Error)?.message ?? "Something went wrong. Please try again.";
  }
}

export default function LoginPage() {
  const { signInEmail, signUpEmail, signInGoogle } = useAuth();
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

  const google = async () => {
    setError("");
    try {
      await signInGoogle();
    } catch (err) {
      setError(friendlyAuthError(err));
    }
  };

  return (
    <div className="login">
      {/* Left hero panel */}
      <div className="login__hero">
        <div className="login__hero-content">
          <h1 className="login__brand">SPORTIFY</h1>
          <p className="login__tagline">Live the game.</p>
          <p className="login__pitch">
            Watch live sports with friends, chat in real time, and build your
            crew — all in one arena.
          </p>
          <ul className="login__features">
            <li>⚡ Real-time watch party rooms</li>
            <li>💬 Live chat with emoji reactions</li>
            <li>🤝 Friends & requests</li>
            <li>🔒 Private rooms with access codes</li>
          </ul>
        </div>
      </div>

      {/* Right form panel */}
      <div className="login__panel">
        <div className="login__form-wrap fade-up">
          <h2>{isSignUp ? "Create your account" : "Welcome back"}</h2>
          <p className="login__sub">
            {isSignUp
              ? "Join the arena in seconds."
              : "Sign in to jump back into the action."}
          </p>

          <form onSubmit={submit} className="login__form">
            {isSignUp && (
              <div>
                <label className="label">Display name</label>
                <input
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Asim"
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
                placeholder="you@example.com"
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

          <div className="login__divider"><span>or</span></div>

          <button className="btn btn--ghost login__google" onClick={google}>
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Continue with Google
          </button>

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
