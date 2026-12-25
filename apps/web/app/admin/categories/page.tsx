import { AdminTaxonomy } from "../../../features/admin-operations/admin-operations-ui";
import { PageHead } from "../../../features/admin/components/admin-ui";

export default function AdminCategoriesPage() {
  return (
    <>
      <PageHead eyebrow="Admin" title="Categories & locations" />
      <p className="muted">
        Manage listing amenities and inspect property types and cities currently in use.
      </p>
      <AdminTaxonomy />
    </>
  );
}
