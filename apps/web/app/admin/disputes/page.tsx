import { AdminListingReports } from "@/features/admin/components/admin-listing-reports";
import { AdminReports } from "@/features/admin/components/admin-reports";
import { PageHead } from "@/features/admin/components/admin-ui";

export default function AdminDisputesPage() {
  return (
    <>
      <PageHead eyebrow="Admin" title="Reports & disputes" />
      <p className="muted">
        Act on reported listings and reviews, and see which bookings were cancelled, and why.
      </p>
      <AdminListingReports />
      <AdminReports />
    </>
  );
}
