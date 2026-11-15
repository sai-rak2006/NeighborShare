import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { ApiError, apiRequest } from "../services/api.js";

const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function safeImageUrl(value) {
  if (typeof value !== "string") {
    return "";
  }
  try {
    return new URL(value).protocol === "https:" ? value : "";
  } catch {
    return "";
  }
}

function formatAmount(value) {
  if (value === null || value === undefined || value === "") {
    return "Not provided";
  }
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(amount)
    : "Not provided";
}

function ToolImage({ src, title, className = "" }) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  if (failed) {
    return (
      <div className={`tool-image-fallback ${className}`} role="img" aria-label={`${title}: no image available`}>
        <span aria-hidden="true">n</span>
        <small>NeighborShare</small>
      </div>
    );
  }

  return <img alt={title} className={className} onError={() => setFailed(true)} src={src} />;
}

function formatDate(value) {
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function ToolDetailsPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [tool, setTool] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [availability, setAvailability] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [availabilityRetry, setAvailabilityRetry] = useState(0);
  const validId = UUID_PATTERN.test(id || "");
  const from = location.state?.from;
  const backTo = typeof from === "string" && (from === "/tools" || from.startsWith("/tools?"))
    ? from
    : "/tools";

  useEffect(() => {
    if (!validId) {
      setTool(null);
      setError("This tool address does not contain a valid ID.");
      setIsLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    setTool(null);

    apiRequest(`/tools/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then((response) => {
        if (
          !response ||
          typeof response !== "object" ||
          typeof response.tool_id !== "string" ||
          response.tool_id.toLowerCase() !== id.toLowerCase()
        ) {
          throw new ApiError("The tool response was not in the expected format.");
        }
        setTool(response);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) {
          return;
        }
        setError(
          requestError.status === 404
            ? "This tool is unavailable or no longer listed."
            : requestError.message || "Unable to load this tool."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [id, validId]);

  useEffect(() => {
    if (!tool) {
      setAvailability([]);
      return undefined;
    }

    const controller = new AbortController();
    setAvailabilityLoading(true);
    setAvailabilityError("");

    apiRequest(`/tools/${encodeURIComponent(id)}/availability`, { signal: controller.signal })
      .then((response) => {
        if (!response || !Array.isArray(response.availability)) {
          throw new ApiError("The availability response was not in the expected format.");
        }
        setAvailability(response.availability);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setAvailabilityError(
            requestError.status === 404
              ? "Availability details are not available from the connected backend."
              : requestError.message || "Unable to load availability."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setAvailabilityLoading(false);
        }
      });

    return () => controller.abort();
  }, [id, tool, availabilityRetry]);

  function handleBookingAction() {
    const destination = `${location.pathname}/book`;
    if (isAuthenticated) {
      navigate(destination, {
        state: {
          from: backTo,
          distanceLocation: location.state?.distanceLocation
        }
      });
      return;
    }
    navigate("/login", {
      state: {
        from: destination,
        returnTo: backTo,
        distanceLocation: location.state?.distanceLocation
      }
    });
  }

  if (isLoading) {
    return (
      <section className="detail-state" aria-live="polite">
        <div className="tool-detail-skeleton" />
        <p>Loading tool details…</p>
      </section>
    );
  }

  if (error || !tool) {
    return (
      <section className="tool-state tool-state-error" role="alert">
        <span className="eyebrow">{validId ? "Listing unavailable" : "Invalid tool link"}</span>
        <h1>We couldn’t open this tool.</h1>
        <p>{error || "This tool is unavailable or no longer listed."}</p>
        <Link className="button" to={backTo}>Back to results</Link>
      </section>
    );
  }

  const images = Array.isArray(tool.images) ? tool.images.map(safeImageUrl).filter(Boolean) : [];
  const latitude = tool.latitude === null || tool.latitude === undefined ? null : Number(tool.latitude);
  const longitude = tool.longitude === null || tool.longitude === undefined ? null : Number(tool.longitude);
  const hasCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude);

  return (
    <section className="tool-detail-page" aria-labelledby="tool-detail-title">
      <Link
        className="back-to-results"
        state={{ distanceLocation: location.state?.distanceLocation }}
        to={backTo}
      >
        ← Back to results
      </Link>

      <div className="tool-detail-layout">
        <div className="tool-detail-gallery">
          <ToolImage className="tool-detail-main-image" src={images[0]} title={tool.title} />
          {images.length > 1 && (
            <div className="tool-detail-thumbnails" aria-label="More tool images">
              {images.slice(1).map((src, index) => (
                <ToolImage
                  className="tool-detail-thumbnail"
                  key={`${src}-${index}`}
                  src={src}
                  title={`${tool.title}, image ${index + 2}`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="tool-detail-summary">
          {tool.category && <span className="tool-category">{tool.category}</span>}
          <h1 id="tool-detail-title">{tool.title}</h1>
          {tool.condition && <p className="tool-detail-condition">Condition: {tool.condition}</p>}
          <div className="tool-detail-rate">
            <strong>{formatAmount(tool.daily_rate)}</strong>
            <span>per day</span>
          </div>
          <dl className="tool-detail-pricing">
            <div>
              <dt>Security deposit</dt>
              <dd>{formatAmount(tool.security_deposit)}</dd>
            </div>
          </dl>
          <div className="booking-coming-soon">
            <button
              className="button"
              disabled={user?.user_id === tool.owner_id}
              onClick={handleBookingAction}
              type="button"
            >
              {user?.user_id === tool.owner_id
                ? "This is your listing"
                : isAuthenticated ? "Request to rent this tool" : "Sign in to request this tool"}
            </button>
            <p>Requests are subject to owner approval. Online payment is not available.</p>
          </div>
        </div>
      </div>

      <div className="tool-detail-sections">
        <section className="tool-detail-panel" aria-labelledby="tool-about-title">
          <span className="eyebrow">Tool details</span>
          <h2 id="tool-about-title">About this listing</h2>
          {tool.description ? (
            <p className="tool-description">{tool.description}</p>
          ) : (
            <p className="tool-description tool-muted">No description provided.</p>
          )}
          <dl className="tool-facts">
            {tool.brand && <div><dt>Brand</dt><dd>{tool.brand}</dd></div>}
            {tool.model && <div><dt>Model</dt><dd>{tool.model}</dd></div>}
            {hasCoordinates && (
              <div>
                <dt>Shared location coordinates</dt>
                <dd>{latitude}, {longitude}</dd>
              </div>
            )}
          </dl>
          <p className="tool-owner-note">
            A public owner name or profile is not exposed by the tool endpoint.
          </p>
        </section>

        <section className="tool-detail-panel" aria-labelledby="tool-availability-title">
          <span className="eyebrow">Availability</span>
          <h2 id="tool-availability-title">Unavailable periods</h2>
          {availabilityLoading ? (
            <p className="tool-muted" role="status">Loading availability…</p>
          ) : availabilityError ? (
            <div className="availability-error" role="alert">
              <p>{availabilityError}</p>
              <button
                className="text-button"
                onClick={() => setAvailabilityRetry((count) => count + 1)}
                type="button"
              >
                Retry
              </button>
            </div>
          ) : availability.length === 0 ? (
            <p className="tool-muted">No unavailable periods are currently listed.</p>
          ) : (
            <ul className="availability-list">
              {availability.map((period) => (
                <li key={period.availability_id}>
                  <span>{formatDate(period.start_date)} – {formatDate(period.end_date)}</span>
                  <span className="availability-status">{String(period.status).replaceAll("_", " ")}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="tool-muted">These listed periods do not replace a date-specific booking availability check.</p>
        </section>
      </div>
    </section>
  );
}

export default ToolDetailsPage;
