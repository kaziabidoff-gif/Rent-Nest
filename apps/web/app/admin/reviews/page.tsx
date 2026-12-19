import { ReviewModerationQueue } from "../../components/review-moderation-queue";
import { AdminLayout } from "../admin-ui";

export default function ReviewModerationPage() {
  return <AdminLayout><div className="admin-page-title"><h2>Review moderation</h2><p>Review AI flags, customer reports, and failed automated audits.</p></div><ReviewModerationQueue /></AdminLayout>;
}
