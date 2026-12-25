import { ReviewModerationQueue } from "../../../features/reviews/components/review-moderation-queue";

export default function ReviewModerationPage() {
  return (
    <main className="browse">
      <div className="eyebrow">Administration</div>
      <h1>Review moderation</h1>
      <p className="muted">
        AI flags and customer reports are recommendations for administrator review.
      </p>
      <ReviewModerationQueue />
    </main>
  );
}
