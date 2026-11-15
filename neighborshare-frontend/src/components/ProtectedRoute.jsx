import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

function ProtectedRoute({ children }) {
  const { status, authError, restoreSession } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <div className="auth-state" role="status" aria-live="polite">
        <span className="loading-spinner" aria-hidden="true" />
        Checking your session…
      </div>
    );
  }

  if (status === "error") {
    return (
      <section className="auth-state auth-state-error" role="alert">
        <h1>We couldn’t check your session</h1>
        <p>{authError}</p>
        <button className="button" type="button" onClick={restoreSession}>
          Try again
        </button>
      </section>
    );
  }

  if (status !== "authenticated") {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return children;
}

export default ProtectedRoute;
