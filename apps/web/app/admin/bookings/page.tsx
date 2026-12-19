import { AdminBookings } from "../../../features/admin-operations/admin-operations-ui";
import { PageHead } from "../../../features/admin/components/admin-ui";

export default function AdminBookingsPage() {
  return (
    <>
      <PageHead eyebrow="Admin" title="Bookings & payments" />
      <p className="muted">Inspect booking and payment records from the platform database.</p>
      <AdminBookings />
    </>
  );
}
