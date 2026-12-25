import { MyReviews } from "../../../features/reviews/components/my-reviews";

export default function DashboardReviewsPage() {
  return (
    <section className="browse">
      <div className="eyebrow">Customer</div>
      <h1>My reviews</h1>
      <p className="muted">Manage reviews you submitted for completed bookings.</p>
      <MyReviews />
    </section>
  );
}
