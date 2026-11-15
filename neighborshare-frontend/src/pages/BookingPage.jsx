import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import AsyncState from "../components/AsyncState.jsx";
import { ApiError, apiRequest } from "../services/api.js";
import {
  calculateBookingQuote,
  findAvailabilityConflict,
  validateBookingDates
} from "../services/booking.js";

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function amount(value) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
}

function BookingPage() {
  const { id } = useParams();
  const { user, authenticatedRequest } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [tool, setTool] = useState(null);
  const [availability, setAvailability] = useState([]);
  const [availabilityError, setAvailabilityError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [booking, setBooking] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError("");
    Promise.allSettled([
      apiRequest(`/tools/${encodeURIComponent(id)}`, { signal: controller.signal }),
      apiRequest(`/tools/${encodeURIComponent(id)}/availability`, { signal: controller.signal })
    ]).then(([toolResult, availabilityResult]) => {
      if (toolResult.status === "rejected") {
        throw toolResult.reason;
      }
      const toolResponse = toolResult.value;
      if (!toolResponse || typeof toolResponse !== "object" || !toolResponse.tool_id) {
        throw new ApiError("The tool response was not in the expected format.");
      }
      setTool(toolResponse);
      if (availabilityResult.status === "fulfilled" && Array.isArray(availabilityResult.value?.availability)) {
        setAvailability(availabilityResult.value.availability);
        setAvailabilityError("");
      } else {
        setAvailability([]);
        setAvailabilityError(
          availabilityResult.status === "rejected"
            ? availabilityResult.reason?.message || "Availability could not be loaded."
            : "Availability response was not in the expected format."
        );
      }
    }).catch((error) => {
      if (!controller.signal.aborted) {
        setLoadError(
          error.status === 404
            ? "This tool is unavailable or no longer listed."
            : error.message || "Unable to load this booking."
        );
      }
    }).finally(() => {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    });
    return () => controller.abort();
  }, [id]);

  const dateError = startDate && endDate
    ? validateBookingDates(startDate, endDate)
    : "";
  const availabilityConflict = startDate && endDate
    ? findAvailabilityConflict(startDate, endDate, availability)
    : null;
  const quote = useMemo(
    () => tool && startDate && endDate
      ? calculateBookingQuote(startDate, endDate, tool.daily_rate, tool.security_deposit)
      : null,
    [tool, startDate, endDate]
  );
  const minDate = localDateValue();
  const sameDayAsOwner = Boolean(tool?.owner_id && user?.user_id === tool.owner_id);

  async function submitBooking(event) {
    event.preventDefault();
    setFormError("");
    const validationError = validateBookingDates(startDate, endDate);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    if (!quote) {
      setFormError("The listing does not contain valid pricing, so an estimate cannot be shown.");
      return;
    }
    if (availabilityConflict) {
      setFormError("Those dates overlap an unavailable period. Choose different dates.");
      return;
    }
    if (sameDayAsOwner) {
      setFormError("You cannot request to rent your own tool.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authenticatedRequest("/bookings", {
        method: "POST",
        body: JSON.stringify({
          tool_id: tool.tool_id,
          start_date: startDate,
          end_date: endDate
        })
      });
      if (!response?.booking?.booking_id) {
        throw new ApiError("The booking response was not in the expected format.");
      }
      setBooking(response.booking);
    } catch (error) {
      setFormError(
        error.status === 409
          ? `${error.message} Choose another date range and try again.`
          : error.message || "Unable to submit your booking request."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return <div className="auth-state" role="status">Loading booking details…</div>;
  }
  if (loadError || !tool) {
    return (
      <AsyncState
        action={<Link className="button" to="/tools">Back to tools</Link>}
        error
        message={loadError || "This tool is unavailable."}
        title="Booking is unavailable"
      />
    );
  }

  if (booking) {
    return (
      <section className="account-page" aria-labelledby="booking-success-title">
        <div className="account-heading">
          <span className="eyebrow">Request sent</span>
          <h1 id="booking-success-title">Your request is with the owner.</h1>
          <p>Booking requests start as pending. Payment is not available because a verified payment provider is not configured.</p>
        </div>
        <article className="account-card booking-confirmation">
          <h2>{tool.title}</h2>
          <dl className="account-facts">
            <div><dt>Booking ID</dt><dd>{booking.booking_id}</dd></div>
            <div><dt>Dates</dt><dd>{startDate} – {endDate}</dd></div>
            <div><dt>Estimated total</dt><dd>{amount(quote.totalAmount)}</dd></div>
            <div><dt>Booking status</dt><dd>{booking.status}</dd></div>
            <div><dt>Payment status</dt><dd>{booking.payment_status}</dd></div>
          </dl>
          <p className="payment-note">The server calculates the authoritative booking total. No payment has been taken.</p>
          <Link className="button" to="/bookings">View my bookings</Link>
        </article>
      </section>
    );
  }

  return (
    <section className="account-page" aria-labelledby="booking-title">
      <Link
        className="back-to-results"
        state={{ from: location.state?.from, distanceLocation: location.state?.distanceLocation }}
        to={`/tools/${encodeURIComponent(id)}`}
      >
        ← Back to tool
      </Link>
      <div className="account-heading">
        <span className="eyebrow">Booking request</span>
        <h1 id="booking-title">Choose your dates.</h1>
        <p>Send a request to the owner. You will not be charged here.</p>
      </div>
      <div className="booking-layout">
        <form className="account-card account-form" onSubmit={submitBooking} noValidate>
          <h2>{tool.title}</h2>
          {formError && <p className="form-alert" role="alert">{formError}</p>}
          {availabilityError && <p className="account-inline-note" role="status">{availabilityError} The server will still check dates when you submit.</p>}
          <div className="booking-date-grid">
            <label htmlFor="booking-start">Start date
              <input
                id="booking-start"
                min={minDate}
                onChange={(event) => {
                  setStartDate(event.target.value);
                  setFormError("");
                }}
                required
                type="date"
                value={startDate}
              />
            </label>
            <label htmlFor="booking-end">End date
              <input
                id="booking-end"
                min={startDate || minDate}
                onChange={(event) => {
                  setEndDate(event.target.value);
                  setFormError("");
                }}
                required
                type="date"
                value={endDate}
              />
            </label>
          </div>
          {dateError && <p className="tool-filter-error" role="alert">{dateError}</p>}
          {availabilityConflict && <p className="tool-filter-error" role="alert">This range overlaps a listed {availabilityConflict.status.toLowerCase().replaceAll("_", " ")} period.</p>}
          {sameDayAsOwner && <p className="tool-filter-error" role="alert">This is your listing; owners cannot book their own tool.</p>}
          <button
            className="button auth-submit"
            disabled={isSubmitting || !startDate || !endDate || Boolean(dateError) || Boolean(availabilityConflict) || sameDayAsOwner}
            type="submit"
          >
            {isSubmitting ? "Sending request…" : "Send booking request"}
          </button>
        </form>

        <aside className="account-card booking-summary" aria-labelledby="booking-summary-title">
          <span className="eyebrow">Estimate</span>
          <h2 id="booking-summary-title">Price breakdown</h2>
          <dl className="account-facts">
            <div><dt>Daily rate</dt><dd>{amount(Number(tool.daily_rate))} / day</dd></div>
            <div><dt>Rental days</dt><dd>{quote?.numberOfDays ?? "—"}</dd></div>
            <div><dt>Rental amount</dt><dd>{quote ? amount(quote.rentalAmount) : "—"}</dd></div>
            <div><dt>Security deposit</dt><dd>{amount(Number(tool.security_deposit || 0))}</dd></div>
            <div className="booking-total"><dt>Estimated total</dt><dd>{quote ? amount(quote.totalAmount) : "—"}</dd></div>
          </dl>
          <p className="payment-note">
            Estimate only. The backend recalculates pricing and validates availability. Payment processing is not configured.
          </p>
        </aside>
      </div>
    </section>
  );
}

export default BookingPage;
