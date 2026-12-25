import { AdminSettings } from "@/features/admin/components/admin-settings";
import { PageHead } from "@/features/admin/components/admin-ui";

export default function AdminSettingsPage() {
  return (
    <>
      <PageHead eyebrow="Admin" title="Settings & services" />
      <p className="muted">Check backend service configuration and current platform policies.</p>
      <AdminSettings />
    </>
  );
}
