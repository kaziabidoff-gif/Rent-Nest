import { AdminBookings, AdminLayout } from "../admin-ui";
export default function AdminBookingsPage() { return <AdminLayout><div className="admin-page-title"><h2>Bookings & payments</h2><p>Inspect booking and payment records from the platform database.</p></div><AdminBookings /></AdminLayout>; }
