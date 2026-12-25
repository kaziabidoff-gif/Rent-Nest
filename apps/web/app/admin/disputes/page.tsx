import { AdminReports } from "../../../features/admin-operations/admin-operations-ui";
import { PageHead } from "../../../features/admin/components/admin-ui";

export default function AdminDisputesPage() {
  return (
    <>
      <PageHead eyebrow="Admin" title="Reports & disputes" />
      <p className="muted">
        Resolve customer review reports and inspect pending booking cancellations.
      </p>
      <AdminReports />
    </>
  );
}
