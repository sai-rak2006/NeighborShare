import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import AsyncState from "../components/AsyncState.jsx";
import { ApiError } from "../services/api.js";

function ReviewsPage() {
  const { id } = useParams();
  const { authenticatedRequest } = useAuth();
  const [reviews, setReviews] = useState([]);
  const [rating, setRating] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    Promise.all([
      authenticatedRequest(`/users/${encodeURIComponent(id)}/reviews?limit=100&offset=0`, { signal: controller.signal }),
      authenticatedRequest(`/users/${encodeURIComponent(id)}/rating`, { signal: controller.signal })
    ]).then(([reviewResponse, ratingResponse]) => {
      if (!Array.isArray(reviewResponse?.reviews) || ratingResponse?.user_id !== id) {
        throw new ApiError("The reviews response was not in the expected format.");
      }
      setReviews(reviewResponse.reviews);
      setRating(ratingResponse);
    }).catch((requestError) => {
      if (!controller.signal.aborted) {
        setError(requestError.message || "Unable to load community reviews.");
      }
    }).finally(() => {
      if (!controller.signal.aborted) setIsLoading(false);
    });
    return () => controller.abort();
  }, [authenticatedRequest, id]);

  if (isLoading) return <div className="auth-state" role="status">Loading reviews…</div>;
  if (error) {
    return <AsyncState error message={error} title="Reviews unavailable" />;
  }

  return (
    <section className="account-page" aria-labelledby="reviews-title">
      <div className="account-heading">
        <span className="eyebrow">Trust built over time</span>
        <h1 id="reviews-title">Community reviews</h1>
        {rating && (
          <p className="review-rating-summary">
            <strong>{Number(rating.trust_rating).toFixed(2)}</strong> average · {rating.review_count} {rating.review_count === 1 ? "review" : "reviews"}
          </p>
        )}
      </div>
      {reviews.length === 0 ? (
        <div className="account-empty">
          <h2>No reviews yet.</h2>
          <p>Reviews from completed bookings will appear here.</p>
        </div>
      ) : (
        <div className="account-card-list">
          {reviews.map((review) => (
            <article className="account-card review-card" key={review.review_id}>
              <div className="booking-card-heading">
                <div>
                  <span className="eyebrow">Neighbor review</span>
                  <h2>{review.rating} / 5</h2>
                </div>
                <time dateTime={review.created_at}>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(review.created_at))}</time>
              </div>
              <p>{review.review_comment || "No written comment."}</p>
              <small>Reviewer ID: {review.reviewer_id}</small>
            </article>
          ))}
        </div>
      )}
      {reviews.length === 100 && <p className="account-inline-note">Showing the latest 100 reviews.</p>}
    </section>
  );
}

export default ReviewsPage;
