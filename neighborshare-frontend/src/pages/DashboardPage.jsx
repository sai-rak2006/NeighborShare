import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import AsyncState from "../components/AsyncState.jsx";
import { ApiError, apiRequest } from "../services/api.js";

function DashboardPage() {
  const { user, authenticatedRequest } = useAuth();
  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError("");

    Promise.allSettled([
      authenticatedRequest("/bookings"),
      authenticatedRequest("/notifications/unread-count"),
      apiRequest("/tools?limit=100")
    ]).then((results) => {
      if (!active) return;
      const [bookingResult, notificationResult, toolResult] = results;
      const failures = results.filter((result) => result.status === "rejected");
      if (failures.length === results.length) {
        setError(failures[0].reason?.message || "Unable to load your dashboard.");
        setSummary(null);
        return;
      }
      const bookings = bookingResult.status === "fulfilled" && Array.isArray(bookingResult.value)
        ? bookingResult.value
        : [];
      const tools = toolResult.status === "fulfilled" && Array.isArray(toolResult.value)
        ? toolResult.value.filter((tool) => tool.owner_id === user?.user_id)
        : [];
      const unreadCount = notificationResult.status === "fulfilled"
        ? Number(notificationResult.value?.unread_count) || 0
        : null;
      setSummary({ bookings, tools, unreadCount, failures: failures.length });
      setError("");
    }).catch((requestError) => {
      if (active) setError(requestError.message || "Unable to load your dashboard.");
    }).finally(() => {
      if (active) setIsLoading(false);
    });

    return () => { active = false; };
  }, [authenticatedRequest, user?.user_id]);

  if (isLoading) {
    return <div className="auth-state" role="status">Loading your neighborhood dashboard…</div>;
  }
  if (!summary) {
    return <AsyncState error message={error} title="Dashboard unavailable" />;
  }

  const incomingCount = summary.bookings.filter((booking) =>
    booking.lender_id === user?.user_id && booking.status === "PENDING"
  ).length;
  const outgoingCount = summary.bookings.filter((booking) =>
    booking.borrower_id === user?.user_id
  ).length;

  return (
    <section className="account-page" aria-labelledby="dashboard-title">
      <div className="account-heading dashboard-heading">
        <div>
          <span className="eyebrow">Your NeighborShare</span>
          <h1 id="dashboard-title">Hello, {user?.full_name?.split(/\s+/)[0] || "neighbor"}.</h1>
          <p>Keep up with the things you share and borrow.</p>
        </div>
        <Link className="button" to="/my-tools">List a tool</Link>
      </div>
      {summary.failures > 0 && (
        <p className="account-inline-note" role="status">
          Some dashboard sections could not be refreshed. You can open each section to retry.
        </p>
      )}
      <div className="dashboard-stat-grid">
        <Link className="dashboard-stat" to="/my-tools">
          <span>My active listings</span>
          <strong>{summary.tools.length}</strong>
        </Link>
        <Link className="dashboard-stat" to="/bookings">
          <span>My rentals</span>
          <strong>{outgoingCount}</strong>
        </Link>
        <Link className="dashboard-stat" to="/bookings">
          <span>Pending requests</span>
          <strong>{incomingCount}</strong>
        </Link>
        <Link className="dashboard-stat" to="/notifications">
          <span>Unread notifications</span>
          <strong>{summary.unreadCount ?? "—"}</strong>
        </Link>
      </div>
      <section className="account-section">
        <div className="account-section-heading"><h2>Quick actions</h2></div>
        <div className="dashboard-action-grid">
          <Link className="dashboard-action" to="/tools"><span aria-hidden="true">⌕</span><strong>Find a tool</strong><small>Explore active community listings</small></Link>
          <Link className="dashboard-action" to="/bookings"><span aria-hidden="true">↔</span><strong>Manage bookings</strong><small>Review requests and rental status</small></Link>
          <Link className="dashboard-action" to="/profile"><span aria-hidden="true">◎</span><strong>Update profile</strong><small>Keep your neighbor details current</small></Link>
          <Link className="dashboard-action" to="/notifications"><span aria-hidden="true">◉</span><strong>Notifications</strong><small>See updates on shared bookings</small></Link>
        </div>
      </section>
      <p className="account-inline-note">
        Listing counts are based on up to 100 newest active listings because the backend has no owner-scoped listing endpoint.
      </p>
    </section>
  );
}

export default DashboardPage;
