import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { getSafeInternalPath } from "../services/navigation.js";

function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ email: normalizedEmail, password });
      setPassword("");
      const destination = getSafeInternalPath(location.state?.from);
      navigate(destination, {
        replace: true,
        state: {
          authMessage: "You’re signed in. Welcome back.",
          from: location.state?.returnTo,
          distanceLocation: location.state?.distanceLocation
        }
      });
    } catch (requestError) {
      setError(requestError.message || "Unable to sign in. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isAuthenticated) {
    return <Navigate to={getSafeInternalPath(location.state?.from)} replace />;
  }

  return (
    <section className="auth-layout" aria-labelledby="login-title">
      <div className="auth-aside">
        <span className="eyebrow">Good to have you back</span>
        <h1>Share more. Carry less.</h1>
        <p>Sign in to pick up where your neighborhood left off.</p>
        <div className="auth-aside-mark" aria-hidden="true">n</div>
      </div>
      <div className="auth-card">
        <span className="eyebrow">Welcome back</span>
        <h2 id="login-title">Sign in</h2>
        <p className="auth-intro">Use the email address linked to your account.</p>

        {error && <div className="form-alert" role="alert">{error}</div>}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label htmlFor="login-email">Email address</label>
          <input
            autoComplete="email"
            autoFocus
            id="login-email"
            inputMode="email"
            maxLength={255}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            type="email"
            value={email}
          />

          <label htmlFor="login-password">Password</label>
          <div className="password-field">
            <input
              autoComplete="current-password"
              id="login-password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type={showPassword ? "text" : "password"}
              value={password}
            />
            <button
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="password-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
              type="button"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          <button className="button auth-submit" disabled={isSubmitting} type="submit">
            {isSubmitting ? (
              <>
                <span className="loading-spinner loading-spinner-light" aria-hidden="true" />
                Signing in…
              </>
            ) : "Sign in"}
          </button>
        </form>

        <p className="auth-switch">
          New to NeighborShare? <Link state={location.state} to="/register">Create an account</Link>
        </p>
      </div>
    </section>
  );
}

export default LoginPage;
