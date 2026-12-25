"use client";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";
import { type ListingType } from "@/features/listings/listings.types";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Review = {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  reviewer?: { displayName: string };
};
type ReviewData = {
  summary: {
    averageRating: number | null;
    totalReviews: number;
    distribution: Array<{ rating: number; count: number }>;
  };
  reviews: Review[];
  nextCursor: string | null;
};
type EligibleBooking = { id: string; endAt: string };
type Eligibility = { bookings: EligibleBooking[]; visits: EligibleBooking[] };
/** A finished stay or viewing that can be reviewed. */
type ReviewSource = { key: "bookingId" | "visitId"; id: string; label: string };

function reviewSources({ bookings, visits }: Eligibility): ReviewSource[] {
  const day = (value: string) =>
    new Date(value).toLocaleDateString("en-GB", { dateStyle: "medium" });
  return [
    ...bookings.map((booking) => ({
      key: "bookingId" as const,
      id: booking.id,
      label: `Booking completed ${day(booking.endAt)}`,
    })),
    ...visits.map((visit) => ({
      key: "visitId" as const,
      id: visit.id,
      label: `Visit on ${day(visit.endAt)}`,
    })),
  ];
}
async function readBody(response: Response) {
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message ?? "Review request failed.");
  return body.data;
}

function Stars({ value }: { value: number }) {
  return (
    <span className="review-stars" aria-label={`${value} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} aria-hidden="true">
          {i < value ? "★" : "☆"}
        </span>
      ))}
    </span>
  );
}

export function ReviewsSection({
  listingId,
  listingTitle,
  listingType,
}: {
  listingId: string;
  listingTitle: string;
  listingType: ListingType;
}) {
  /** Homes are reviewed after a viewing; everything else after a booking. */
  const needed = listingType === "LONG_TERM" ? "a completed visit" : "a completed booking";
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [data, setData] = useState<ReviewData | null>(null);
  const [sources, setSources] = useState<ReviewSource[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [eligibilityError, setEligibilityError] = useState("");
  const [message, setMessage] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const [sort, setSort] = useState<"newest" | "oldest" | "highest" | "lowest">("newest");
  const [reportId, setReportId] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [reportDescription, setReportDescription] = useState("");
  const loadPage = useCallback(
    async (next?: string, selectedSort = sort) => {
      const query = new URLSearchParams({
        limit: "8",
        sort: selectedSort,
        ...(next ? { cursor: next } : {}),
      });
      const body = (await readBody(
        await fetch(`${apiUrl}/api/v1/listings/${listingId}/reviews?${query}`),
      )) as ReviewData;
      setData((current) =>
        next && current ? { ...body, reviews: [...current.reviews, ...body.reviews] } : body,
      );
      setCursor(body.nextCursor);
    },
    [listingId, sort],
  );
  useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-side fetch on mount/input change; state updates follow async work
    void loadPage().catch((cause) => {
      if (live) setError(cause instanceof Error ? cause.message : "Reviews could not be loaded.");
    });
    return () => {
      live = false;
    };
  }, [loadPage]);
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let live = true;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("Sign in again to check review eligibility.");
        await ensureApiUser(token);
        const response = await fetch(
          `${apiUrl}/api/v1/reviews/eligibility?listingId=${listingId}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        const found = reviewSources((await readBody(response)) as Eligibility);
        if (live) {
          setSources(found);
          setSourceId(found[0]?.id ?? "");
        }
      } catch (cause) {
        if (live)
          setEligibilityError(
            cause instanceof Error ? cause.message : "Review eligibility could not be checked.",
          );
      }
    })();
    return () => {
      live = false;
    };
  }, [getToken, isLoaded, isSignedIn, listingId]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const source = sources.find((item) => item.id === sourceId);
    if (!source) return;
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in again to submit a review.");
      await ensureApiUser(token);
      await readBody(
        await fetch(`${apiUrl}/api/v1/reviews`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ [source.key]: source.id, rating, comment }),
        }),
      );
      setComment("");
      setMessage("Your review was submitted. Flagged reviews are sent to manual review.");
      await loadPage();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Review could not be submitted.");
    } finally {
      setBusy(false);
    }
  }
  async function report(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in to report a review.");
      await ensureApiUser(token);
      const reason = [reportReason, reportDescription.trim()].filter(Boolean).join(": ");
      await readBody(
        await fetch(`${apiUrl}/api/v1/reviews/${reportId}/reports`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        }),
      );
      setReportId("");
      setReportReason("");
      setReportDescription("");
      setMessage("Report sent to the moderation team.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Report could not be sent.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="reviews-section" aria-labelledby="reviews-heading">
      <div className="reviews-heading">
        <div>
          <div className="eyebrow">Guest experiences</div>
          <h2 id="reviews-heading">Reviews &amp; ratings</h2>
        </div>
        {data && data.summary.totalReviews > 0 && (
          <div className="rating-summary">
            <strong>{data.summary.averageRating?.toFixed(1) ?? "—"}</strong>
            <Stars value={Math.round(data.summary.averageRating ?? 0)} />
            <span>
              {data.summary.totalReviews} {data.summary.totalReviews === 1 ? "review" : "reviews"}
            </span>
          </div>
        )}
      </div>
      {data && data.summary.totalReviews > 0 && (
        <div className="rating-distribution" aria-label="Rating distribution">
          {data.summary.distribution
            .slice()
            .reverse()
            .map((row) => (
              <div key={row.rating}>
                <span>{row.rating} ★</span>
                <span className="rating-track">
                  <span
                    style={{
                      width: `${(row.count / data.summary.totalReviews) * 100}%`,
                    }}
                  />
                </span>
                <span>{row.count}</span>
              </div>
            ))}
        </div>
      )}
      {error && (
        <p role="alert" className="review-notice error">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="review-notice">
          {message}
        </p>
      )}
      {!data && !error && <p role="status">Loading reviews…</p>}
      {data?.reviews.length === 0 && <p className="muted">No reviews yet.</p>}
      {data && data.reviews.length > 0 && (
        <label className="review-sort">
          Sort reviews
          <select
            value={sort}
            onChange={(event) => {
              const selectedSort = event.target.value;
              if (
                selectedSort === "newest" ||
                selectedSort === "oldest" ||
                selectedSort === "highest" ||
                selectedSort === "lowest"
              ) {
                setSort(selectedSort);
                setCursor(null);
              }
            }}
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="highest">Highest rated</option>
            <option value="lowest">Lowest rated</option>
          </select>
        </label>
      )}
      <div className="review-list">
        {data?.reviews.map((review) => (
          <article className="review-card" key={review.id}>
            <div className="review-card-head">
              <div>
                <strong>{review.reviewer?.displayName ?? "Rent & Nest customer"}</strong>
                <div>
                  <Stars value={review.rating} />
                </div>
              </div>
              <time dateTime={review.createdAt}>
                {new Date(review.createdAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}
              </time>
            </div>
            <p>{review.comment}</p>
            {isSignedIn && (
              <button
                className="text-button"
                type="button"
                onClick={() => {
                  setReportId(review.id);
                  setReportReason("");
                  setReportDescription("");
                }}
              >
                Report review
              </button>
            )}
            {reportId === review.id && (
              <form className="review-report-form" onSubmit={report}>
                <label htmlFor="report-reason">
                  Reason for reporting
                  <select
                    id="report-reason"
                    required
                    value={reportReason}
                    onChange={(event) => setReportReason(event.target.value)}
                  >
                    <option value="">Choose a reason</option>
                    <option value="Abusive or hateful content">Abusive or hateful content</option>
                    <option value="Spam or irrelevant">Spam or irrelevant</option>
                    <option value="Personal information">Personal information</option>
                    <option value="Other policy concern">Other policy concern</option>
                  </select>
                </label>
                <label htmlFor="report-description">
                  Additional details (optional)
                  <textarea
                    id="report-description"
                    maxLength={900}
                    value={reportDescription}
                    onChange={(event) => setReportDescription(event.target.value)}
                  />
                </label>
                <div className="review-form-actions">
                  <button className="button" disabled={busy || !reportReason}>
                    Send report
                  </button>
                  <button className="text-button" type="button" onClick={() => setReportId("")}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </article>
        ))}
      </div>
      {cursor && (
        <button
          className="button secondary"
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void loadPage(cursor)
              .catch((cause) =>
                setError(
                  cause instanceof Error ? cause.message : "More reviews could not be loaded.",
                ),
              )
              .finally(() => setBusy(false));
          }}
        >
          {busy ? "Loading…" : "Load more reviews"}
        </button>
      )}
      {isLoaded && !isSignedIn && (
        <p className="muted">
          <Link href={`/sign-in?redirect_url=/listings/${listingId}`}>Sign in</Link> to write a
          review after {needed}.
        </p>
      )}
      {isSignedIn && sources.length > 0 && (
        <form className="review-form" onSubmit={submit}>
          <h3>Write a review about {listingTitle}</h3>
          <label>
            What you are reviewing
            <select required value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.label}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Your rating</legend>
            <div className="star-selector">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-label={`${value} star${value === 1 ? "" : "s"}`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                >
                  {value <= rating ? "★" : "☆"}
                </button>
              ))}
            </div>
            <span className="rating-value">{rating} / 5 stars</span>
          </fieldset>
          <label>
            Tell other renters about your experience
            <textarea
              minLength={20}
              maxLength={2000}
              required
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Share helpful details about your stay (20–2000 characters)."
            />
          </label>
          <p className="review-character-count" aria-live="polite">
            {comment.length} / 2000 characters (minimum 20)
          </p>
          <p className="muted">
            Reviews publish immediately unless AI flags them for manual moderation.
          </p>
          <button className="button" disabled={busy || !sourceId}>
            {busy ? "Submitting…" : "Submit review"}
          </button>
        </form>
      )}
      {isSignedIn && eligibilityError && (
        <p role="alert" className="review-notice error">
          {eligibilityError}
        </p>
      )}
      {isSignedIn && !eligibilityError && sources.length === 0 && (
        <p className="muted">
          You can write a review after {needed}.{" "}
          <Link href="/dashboard/reviews">View your reviews</Link>
        </p>
      )}
    </section>
  );
}
