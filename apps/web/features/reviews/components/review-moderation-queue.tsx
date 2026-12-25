"use client";
import { useAsk, useConfirm } from "@/shared/ui/confirm/confirm-box";
import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type QueueReview = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  aiFlagReason: string | null;
  listing: { id: string; title: string };
  reviewer?: { displayName: string };
};
type QueueData = {
  reviews: QueueReview[];
  reports: Array<{
    reviewId: string;
    reason: string;
    createdAt: string;
    reporter: { displayName: string };
    review: QueueReview;
  }>;
  auditFailures: Array<{ review: QueueReview; outputSummary: string; createdAt: string }>;
};
async function body(response: Response) {
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message ?? "Moderation request failed.");
  return result.data;
}

export function ReviewModerationQueue() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const ask = useAsk();
  const confirm = useConfirm();
  const [queue, setQueue] = useState<QueueData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  async function token() {
    const value = await getToken();
    if (!value) throw new Error("Sign in with an administrator account.");
    await ensureApiUser(value);
    return value;
  }
  async function load() {
    const value = await token();
    setQueue(
      (await body(
        await fetch(`${apiUrl}/api/v1/reviews/moderation`, {
          headers: { Authorization: `Bearer ${value}` },
          cache: "no-store",
        }),
      )) as QueueData,
    );
  }
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- client-side fetch on mount/input change; state updates follow async work
    void load().catch((cause) => {
      if (live) setError(cause instanceof Error ? cause.message : "Moderation queue unavailable.");
    });
    return () => {
      live = false;
    }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getToken, isLoaded, isSignedIn]);
  async function decide(id: string, decision: "APPROVE" | "REJECT") {
    let reason: string | null = "";
    if (decision === "APPROVE") {
      if (!(await confirm({ title: "Approve and publish this review?" }))) return;
    } else {
      reason = await ask({
        title: "Reject and hide this review?",
        label: "Reason (optional)",
        confirmLabel: "Reject",
        danger: true,
      });
    }
    if (reason === null) return;
    setBusy(id);
    setError("");
    try {
      const value = await token();
      await body(
        await fetch(`${apiUrl}/api/v1/reviews/${id}/moderation`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${value}`, "Content-Type": "application/json" },
          body: JSON.stringify({ decision, reason }),
        }),
      );
      await load();
      setMessage(
        decision === "APPROVE"
          ? "Review approved and published; reporter notices resolved."
          : "Review rejected and reporter notices resolved.",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Decision could not be saved.");
    } finally {
      setBusy("");
    }
  }
  if (!isLoaded) return <p role="status">Loading moderation access…</p>;
  if (!isSignedIn) return <p>Administrator sign-in is required.</p>;
  if (!queue && !error) return <p role="status">Loading moderation queue…</p>;
  const combined = new Map<string, QueueReview>();
  for (const review of queue?.reviews ?? []) combined.set(review.id, review);
  for (const report of queue?.reports ?? []) combined.set(report.reviewId, report.review);
  for (const audit of queue?.auditFailures ?? []) combined.set(audit.review.id, audit.review);
  return (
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
      {!combined.size && !error && <div className="panel">No reviews need moderation.</div>}
      {[...combined.values()].map((review) => (
        <article className="review-card" key={review.id}>
          <div className="review-card-head">
            <strong>{review.listing.title}</strong>
            <time dateTime={review.createdAt}>
              {new Date(review.createdAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}
            </time>
          </div>
          <p>
            By {review.reviewer?.displayName ?? "Rent & Nest customer"} · {review.rating}/5 stars
          </p>
          <p>{review.comment || "No written comment."}</p>
          {review.aiFlagReason && (
            <p className="review-notice">AI flag for manual review: {review.aiFlagReason}</p>
          )}
          {queue?.auditFailures
            .filter((audit) => audit.review.id === review.id)
            .map((audit) => (
              <p
                className="review-notice error"
                role="status"
                key={`${review.id}-${audit.createdAt}`}
              >
                AI moderation failed or was unavailable. This review is held for manual review.{" "}
                {audit.outputSummary}
              </p>
            ))}
          {queue?.reports
            .filter((report) => report.reviewId === review.id)
            .map((report) => (
              <p className="review-report-note" key={`${report.reviewId}-${report.createdAt}`}>
                Customer report: {report.reason} — {report.reporter.displayName}
              </p>
            ))}
          <div className="review-form-actions">
            <button
              className="button"
              type="button"
              disabled={busy === review.id}
              onClick={() => void decide(review.id, "APPROVE")}
            >
              Approve and publish
            </button>
            <button
              className="button secondary"
              type="button"
              disabled={busy === review.id}
              onClick={() => void decide(review.id, "REJECT")}
            >
              Reject
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
