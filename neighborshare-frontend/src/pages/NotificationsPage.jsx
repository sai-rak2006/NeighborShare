import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import AsyncState from "../components/AsyncState.jsx";
import { ApiError } from "../services/api.js";

function createdAt(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function NotificationsPage() {
  const { authenticatedRequest } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const [list, count] = await Promise.all([
        authenticatedRequest("/notifications?limit=100&offset=0"),
        authenticatedRequest("/notifications/unread-count")
      ]);
      if (!Array.isArray(list?.notifications) || !Number.isFinite(Number(count?.unread_count))) {
        throw new ApiError("The notification response was not in the expected format.");
      }
      setNotifications(list.notifications);
      setUnreadCount(Number(count.unread_count));
    } catch (requestError) {
      setError(requestError.message || "Unable to load your notifications.");
    } finally {
      setIsLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => { loadNotifications(); }, [loadNotifications, reloadCount]);

  async function markRead(id) {
    setBusy(true);
    setMessage("");
    try {
      await authenticatedRequest(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" });
      setMessage("Notification marked as read.");
      setReloadCount((count) => count + 1);
    } catch (requestError) {
      setMessage(requestError.message || "Unable to update this notification.");
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    setBusy(true);
    setMessage("");
    try {
      await authenticatedRequest("/notifications/read-all", { method: "PATCH" });
      setMessage("All notifications marked as read.");
      setReloadCount((count) => count + 1);
    } catch (requestError) {
      setMessage(requestError.message || "Unable to update notifications.");
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <div className="auth-state" role="status">Loading notifications…</div>;
  if (error) {
    return (
      <AsyncState
        action={<button className="button" onClick={() => setReloadCount((count) => count + 1)} type="button">Retry</button>}
        error
        message={error}
        title="Notifications unavailable"
      />
    );
  }

  return (
    <section className="account-page" aria-labelledby="notifications-title">
      <div className="account-heading dashboard-heading">
        <div>
          <span className="eyebrow">Stay in the loop</span>
          <h1 id="notifications-title">Notifications</h1>
          <p>{unreadCount} unread updates from your NeighborShare activity.</p>
        </div>
        <div className="tool-filter-actions">
          <button className="button button-outline" disabled={busy} onClick={() => setReloadCount((count) => count + 1)} type="button">Refresh</button>
          {unreadCount > 0 && <button className="button" disabled={busy} onClick={markAllRead} type="button">Mark all read</button>}
        </div>
      </div>
      {message && <p className="site-message" role="status">{message}</p>}
      {notifications.length === 0 ? (
        <div className="account-empty">
          <h2>You’re all caught up.</h2>
          <p>Booking and account updates will appear here.</p>
        </div>
      ) : (
        <div className="account-card-list">
          {notifications.map((notification) => (
            <article className={`account-card notification-card${notification.is_read ? "" : " notification-unread"}`} key={notification.notification_id}>
              <div className="notification-indicator" aria-hidden="true" />
              <div className="notification-copy">
                <div className="notification-heading">
                  <span className="eyebrow">{String(notification.notification_type || "Update").replaceAll("_", " ")}</span>
                  {!notification.is_read && <span className="notification-unread-label">Unread</span>}
                </div>
                <p>{notification.message}</p>
                <time dateTime={notification.created_at}>{createdAt(notification.created_at)}</time>
              </div>
              {!notification.is_read && (
                <button className="text-button" disabled={busy} onClick={() => markRead(notification.notification_id)} type="button">
                  Mark read
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      {notifications.length === 100 && <p className="account-inline-note">Showing the latest 100 notifications.</p>}
    </section>
  );
}

export default NotificationsPage;
