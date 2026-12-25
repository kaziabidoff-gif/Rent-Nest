"use client";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@clerk/nextjs";
import { FormEvent, useEffect, useState } from "react";
import { ensureApiUser } from "../../../shared/api/auth-api";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Review = {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  moderationStatus: string;
  moderationReason: string | null;
  aiFlagReason: string | null;
  listing: { id: string; title: string; media?: Array<{ fileUrl: string | null }> };
};
async function request(response: Response) {
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message ?? "Review request failed.");
  return body.data;
}

export function MyReviews() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [items, setItems] = useState<Review[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [editId, setEditId] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function token() {
    const value = await getToken();
    if (!value) throw new Error("Sign in again to manage your reviews.");
    await ensureApiUser(value);
    return value;
  }
  async function load() {
    const value = await token();
    setItems(
      (await request(
        await fetch(`${apiUrl}/api/v1/reviews/mine`, {
          headers: { Authorization: `Bearer ${value}` },
          cache: "no-store",
        }),
      )) as Review[],
    );
  }
  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- client-side fetch on mount/input change; state updates follow async work
      setLoading(false);
      return;
    }
    let live = true;
    void load()
      .catch((cause) => {
        if (live) setError(cause instanceof Error ? cause.message : "Reviews could not be loaded.");
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getToken, isLoaded, isSignedIn]);
  function beginEdit(review: Review) {
    setEditId(review.id);
    setRating(review.rating);
    setComment(review.comment);
    setMessage("");
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const value = await token();
      const updated = (await request(
        await fetch(`${apiUrl}/api/v1/reviews/${editId}`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${value}`, "Content-Type": "application/json" },
          body: JSON.stringify({ rating, comment }),
        }),
      )) as Review;
      setItems((current) =>
        current.map((item) => (item.id === editId ? { ...item, ...updated } : item)),
      );
      setEditId("");
      setMessage("Review updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Review could not be updated.");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setError("");
    try {
      const value = await token();
      await request(
        await fetch(`${apiUrl}/api/v1/reviews/${deleteId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${value}` },
        }),
      );
      setItems((current) => current.filter((item) => item.id !== deleteId));
      setDeleteId("");
      setMessage("Review deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Review could not be deleted.");
    } finally {
      setBusy(false);
    }
  }
  const approvedCount = items.filter((review) => review.moderationStatus === "PUBLISHED").length;
  const pendingCount = items.filter(
    (review) => review.moderationStatus === "PENDING_REVIEW",
  ).length;
  const rejectedCount = items.filter((review) => review.moderationStatus === "REJECTED").length;
  if (!isLoaded || loading) return <p role="status">Loading your reviews…</p>;
  if (!isSignedIn)
    return (
      <div className="panel">
        <h2>Sign in required</h2>
        <Link href="/sign-in?redirect_url=/reviews">Sign in to view your reviews</Link>
      </div>
    );
  return (
    <>
      {!error && (
        <div className="review-summary-cards" aria-label="Review status summary">
          <div>
            <strong>{items.length}</strong>
            <span>Total reviews</span>
          </div>
          <div>
            <strong>{approvedCount}</strong>
            <span>Approved</span>
          </div>
          <div>
            <strong>{pendingCount}</strong>
            <span>Pending</span>
          </div>
          <div>
            <strong>{rejectedCount}</strong>
            <span>Rejected</span>
          </div>
        </div>
      )}
      <div className="review-list">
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
        {!items.length && !error && (
          <div className="panel">
            <p>You have not submitted any reviews.</p>
            <Link href="/listings">Explore listings</Link>
          </div>
        )}
        {items.map((review) => (
          <article className="review-card" key={review.id}>
            <div className="review-card-head">
              <div className="my-review-property">
                {review.listing.media?.[0]?.fileUrl ? (
                  <Image
                    className="my-review-image"
                    src={review.listing.media[0].fileUrl}
                    alt=""
                    width={88}
                    height={72}
                    unoptimized
                  />
                ) : (
                  <div className="my-review-image placeholder" aria-hidden="true" />
                )}
                <div>
                  <Link href={`/listings/${review.listing.id}`}>
                    <strong>{review.listing.title}</strong>
                  </Link>
                  <p className="status-pill">{review.moderationStatus.replaceAll("_", " ")}</p>
                </div>
              </div>
              <time dateTime={review.createdAt}>
                {new Date(review.createdAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}
              </time>
            </div>
            {editId === review.id ? (
              <form className="review-form compact" onSubmit={save}>
                <fieldset>
                  <legend>Rating</legend>
                  <div className="star-selector">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        type="button"
                        key={value}
                        aria-label={`${value} stars`}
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
                  Review text
                  <textarea
                    minLength={20}
                    maxLength={2000}
                    required
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                  />
                </label>
                <p className="review-character-count" aria-live="polite">
                  {comment.length} / 2000 characters
                </p>
                <div className="review-form-actions">
                  <button className="button" disabled={busy}>
                    Save changes
                  </button>
                  <button className="button secondary" type="button" onClick={() => setEditId("")}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="review-stars" aria-label={`${review.rating} out of 5 stars`}>
                  {"★".repeat(review.rating)}
                  {"☆".repeat(5 - review.rating)}
                </div>
                <p>{review.comment}</p>
                {review.moderationStatus === "PENDING_REVIEW" && review.aiFlagReason && (
                  <p className="muted">Awaiting manual review after an automated flag.</p>
                )}
                {review.moderationReason && (
                  <p className="muted">Moderator note: {review.moderationReason}</p>
                )}
                <div className="review-form-actions">
                  <button className="text-button" type="button" onClick={() => beginEdit(review)}>
                    Edit
                  </button>
                  {deleteId === review.id ? (
                    <span className="inline-confirm">
                      Delete this review?{" "}
                      <button
                        className="text-button danger"
                        disabled={busy}
                        onClick={() => void remove()}
                      >
                        Confirm delete
                      </button>
                      <button className="text-button" onClick={() => setDeleteId("")}>
                        Keep it
                      </button>
                    </span>
                  ) : (
                    <button
                      className="text-button danger"
                      type="button"
                      onClick={() => setDeleteId(review.id)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
