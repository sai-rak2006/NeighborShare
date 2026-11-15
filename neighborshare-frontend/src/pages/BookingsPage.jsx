import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import AsyncState from "../components/AsyncState.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { ApiError } from "../services/api.js";

function displayDate(value) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function displayAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(amount)
    : "Not provided";
}

function BookingActions({ booking, userId, busy, onAction }) {
  const isBorrower = booking.borrower_id === userId;
  const isLender = booking.lender_id === userId;
  const actions = [];
  if (isLender && booking.status === "PENDING") {
    actions.push({ key: "confirm", label: "Confirm request", path: `/bookings/${booking.booking_id}/status`, method: "PUT", body: { status: "CONFIRMED" } });
    actions.push({ key: "reject", label: "Reject request", path: `/bookings/${booking.booking_id}/reject`, method: "PUT" });
  }
  if (isBorrower && ["PENDING", "CONFIRMED"].includes(booking.status) && booking.payment_status !== "PAID") {
    actions.push({ key: "cancel", label: "Cancel booking", path: `/bookings/${booking.booking_id}/cancel`, method: "PUT" });
  }
  if (isBorrower && booking.status === "CONFIRMED" && booking.payment_status === "PAID") {
    actions.push({ key: "activate", label: "Activate booking", path: `/bookings/${booking.booking_id}/activate`, method: "PUT" });
  }
  if (isBorrower && booking.status === "ACTIVE") {
    actions.push({ key: "return", label: "Request return", path: `/bookings/${booking.booking_id}/return-request`, method: "PUT" });
  }
  if (isLender && booking.status === "RETURN_REQUESTED") {
    actions.push({ key: "complete", label: "Mark return complete", path: `/bookings/${booking.booking_id}/complete`, method: "PUT" });
  }

  if (actions.length === 0) {
    return null;
  }

  return (
    <div className="booking-action-list">
      {actions.map((action) => (
        <button
          className={action.key === "reject" || action.key === "cancel" ? "button button-outline" : "button"}
          disabled={busy}
          key={action.key}
          onClick={() => onAction(action)}
          type="button"
        >
          {busy ? "Updating…" : action.label}
        </button>
      ))}
    </div>
  );
}

function ReviewForm({ booking, userId, alreadyReviewed, onReviewed }) {
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(alreadyReviewed);
  const { authenticatedRequest } = useAuth();

  useEffect(() => {
    setSubmitted(alreadyReviewed);
  }, [alreadyReviewed]);

  if (booking.status !== "COMPLETED") {
    return null;
  }
  if (submitted) {
    return <p className="review-success" role="status">Your review for this booking has been submitted.</p>;
  }

  async function submitReview(event) {
    event.preventDefault();
    setError("");
    const parsedRating = Number(rating);
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      setError("Choose a rating from 1 to 5.");
      return;
    }
    if (comment.trim().length > 2000) {
      setError("Your review must be 2,000 characters or fewer.");
      return;
    }

    setIsSubmitting(true);
    try {
      await authenticatedRequest(`/bookings/${booking.booking_id}/reviews`, {
        method: "POST",
        body: JSON.stringify({
          rating: parsedRating,
          comment: comment.trim() || null
        })
      });
      setSubmitted(true);
      onReviewed();
    } catch (requestError) {
      setError(
        requestError.status === 409
          ? "You have already reviewed this booking."
          : requestError.message || "Unable to submit your review."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="booking-review-form" onSubmit={submitReview}>
      <label htmlFor={`review-rating-${booking.booking_id}`}>Rate the experience
        <select
          id={`review-rating-${booking.booking_id}`}
          onChange={(event) => setRating(event.target.value)}
          value={rating}
        >
          {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} / 5</option>)}
        </select>
      </label>
      <label htmlFor={`review-comment-${booking.booking_id}`}>Comment (optional)
        <textarea
          id={`review-comment-${booking.booking_id}`}
          maxLength={2000}
          onChange={(event) => setComment(event.target.value)}
          rows={3}
          value={comment}
        />
      </label>
      {error && <p className="tool-filter-error" role="alert">{error}</p>}
      <button className="button button-small" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Submitting…" : "Submit review"}
      </button>
    </form>
  );
}

function BookingCard({ booking, userId, busy, onAction, alreadyReviewed, onReviewed }) {
  const role = booking.borrower_id === userId ? "Borrowed" : "Lent";
  const dateRange = `${displayDate(booking.start_date)} – ${displayDate(booking.end_date)}`;

  return (
    <article className="account-card booking-card">
      <div className="booking-card-heading">
        <div>
          <span className="eyebrow">{role}</span>
          <h2>{booking.tool_title || `Tool ${String(booking.tool_id).slice(0, 8)}`}</h2>
        </div>
        <StatusBadge value={booking.status} />
      </div>
      <dl className="account-facts booking-facts">
        <div><dt>Dates</dt><dd>{dateRange}</dd></div>
        <div><dt>Duration</dt><dd>{booking.number_of_days ?? "—"} days</dd></div>
        <div><dt>Daily rate</dt><dd>{displayAmount(booking.daily_rate_snapshot)}</dd></div>
        <div><dt>Security deposit</dt><dd>{displayAmount(booking.deposit_snapshot)}</dd></div>
        <div><dt>Total</dt><dd>{displayAmount(booking.total_amount)}</dd></div>
        <div><dt>Payment</dt><dd><StatusBadge value={booking.payment_status} /></dd></div>
      </dl>
      {booking.status === "CONFIRMED" && booking.payment_status !== "PAID" && (
        <p className="payment-note">Payment provider is not configured. This booking cannot be activated or paid through NeighborShare.</p>
      )}
      {booking.status === "COMPLETED" && Number(booking.deposit_snapshot) > 0 && (
        <p className="payment-note">The backend does not currently return security deposits automatically.</p>
      )}
      <BookingActions booking={booking} busy={busy} onAction={onAction} userId={userId} />
      {booking.status === "COMPLETED" && (
        <ReviewForm
          alreadyReviewed={alreadyReviewed}
          booking={booking}
          onReviewed={onReviewed}
          userId={userId}
        />
      )}
    </article>
  );
}

function BookingsPage() {
  const { user, authenticatedRequest } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyBookingId, setBusyBookingId] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [reviewedIds, setReviewedIds] = useState(() => new Set());
  const [reloadCount, setReloadCount] = useState(0);

  const loadBookings = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await authenticatedRequest("/bookings");
      if (!Array.isArray(response)) {
        throw new ApiError("The bookings response was not in the expected format.");
      }
      setBookings(response);
    } catch (requestError) {
      setError(requestError.message || "Unable to load your bookings.");
    } finally {
      setIsLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings, reloadCount]);

  useEffect(() => {
    const completed = bookings.filter((booking) => booking.status === "COMPLETED");
    const counterpartyIds = [...new Set(completed.map((booking) =>
      booking.borrower_id === user?.user_id ? booking.lender_id : booking.borrower_id
    ).filter(Boolean))];
    if (!counterpartyIds.length) {
      setReviewedIds(new Set());
      return;
    }
    let active = true;
    Promise.all(counterpartyIds.map((id) =>
      authenticatedRequest(`/users/${encodeURIComponent(id)}/reviews?limit=100&offset=0`)
        .then((response) => response?.reviews || [])
        .catch(() => [])
    )).then((reviewPages) => {
      if (!active) return;
      const reviews = reviewPages.flat();
      setReviewedIds(new Set(reviews
        .filter((review) => review.reviewer_id === user?.user_id)
        .map((review) => review.booking_id)));
    });
    return () => { active = false; };
  }, [authenticatedRequest, bookings, user?.user_id]);

  async function performAction(booking, action) {
    if (action.key === "reject" && !window.confirm("Reject this booking request?")) {
      return;
    }
    if (action.key === "cancel" && !window.confirm("Cancel this booking?")) {
      return;
    }
    setBusyBookingId(booking.booking_id);
    setActionMessage("");
    try {
      await authenticatedRequest(action.path, {
        method: action.method,
        ...(action.body ? { body: JSON.stringify(action.body) } : {})
      });
      setActionMessage("Booking updated.");
      setReloadCount((count) => count + 1);
    } catch (requestError) {
      setActionMessage(requestError.message || "Unable to update this booking.");
    } finally {
      setBusyBookingId("");
    }
  }

  const incoming = bookings.filter((booking) =>
    booking.lender_id === user?.user_id && booking.borrower_id !== user?.user_id
  );
  const outgoing = bookings.filter((booking) =>
    booking.borrower_id === user?.user_id
  );

  if (isLoading) {
    return <div className="auth-state" role="status">Loading your bookings…</div>;
  }
  if (error) {
    return (
      <AsyncState
        action={<button className="button" onClick={() => setReloadCount((count) => count + 1)} type="button">Retry</button>}
        error
        message={error}
        title="Bookings could not be loaded"
      />
    );
  }

  function renderGroup(title, entries) {
    return (
      <section className="account-section" aria-label={title}>
        <div className="account-section-heading">
          <h2>{title}</h2>
          <span>{entries.length}</span>
        </div>
        {entries.length === 0 ? (
          <div className="account-empty">
            <p>{title === "Incoming requests" ? "No neighbors have requested your tools yet." : "Your booking history will appear here."}</p>
          </div>
        ) : (
          <div className="account-card-list">
            {entries.map((booking) => (
              <BookingCard
                alreadyReviewed={reviewedIds.has(booking.booking_id)}
                booking={booking}
                busy={busyBookingId === booking.booking_id}
                key={booking.booking_id}
                onAction={(action) => performAction(booking, action)}
                onReviewed={() => {
                  setReviewedIds((previous) => new Set(previous).add(booking.booking_id));
                }}
                userId={user?.user_id}
              />
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="account-page" aria-labelledby="bookings-title">
      <div className="account-heading">
        <span className="eyebrow">Borrowing and sharing</span>
        <h1 id="bookings-title">Bookings</h1>
        <p>Review requests, track rental dates, and see payment status.</p>
      </div>
      {actionMessage && <p className="site-message" role="status">{actionMessage}</p>}
      {renderGroup("Incoming requests", incoming)}
      {renderGroup("My rentals", outgoing)}
      {bookings.length === 0 && (
        <Link className="button" to="/tools">Explore tools</Link>
      )}
    </section>
  );
}

export default BookingsPage;
