import { AdminLayout, AdminOverview } from "./admin-ui";
export default function AdminHomePage() { return <AdminLayout><div className="admin-page-title"><h2>Overview</h2><p>Current activity across bookings, listings, payments and moderation.</p></div><AdminOverview /></AdminLayout>; }
