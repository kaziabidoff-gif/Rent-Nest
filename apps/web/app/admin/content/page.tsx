import { AdminContent } from "@/features/admin/components/admin-content";
import { PageHead } from "@/features/admin/components/admin-ui";

export default function AdminContentPage() {
  return (
    <>
      <PageHead eyebrow="Admin" title="Content moderation" />
      <p className="muted">Review submitted listings and inspect AI content audit activity.</p>
      <AdminContent />
    </>
  );
}
