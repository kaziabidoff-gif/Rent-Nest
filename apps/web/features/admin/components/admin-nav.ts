/** The seven groups of the admin menu. Every admin page sits in exactly one of them. */
export type AdminCount = "listings" | "hosts" | "reviews" | "reports" | "refunds";
export type AdminPage = { href: string; label: string };
export type AdminGroup = { label: string; count?: AdminCount; pages: AdminPage[] };

export const ADMIN_GROUPS: AdminGroup[] = [
  {
    label: "Listings",
    count: "listings",
    pages: [
      { href: "/admin", label: "Waiting for review" },
      { href: "/admin/listings", label: "All listings" },
      { href: "/admin/categories", label: "Categories & locations" },
      { href: "/admin/content", label: "Content" },
    ],
  },
  { label: "Hosts", count: "hosts", pages: [{ href: "/admin/hosts", label: "Host applications" }] },
  {
    label: "Reviews",
    count: "reviews",
    pages: [{ href: "/admin/reviews", label: "Review moderation" }],
  },
  {
    label: "Reports",
    count: "reports",
    pages: [
      { href: "/admin/disputes", label: "Reports & disputes" },
      { href: "/admin/reports", label: "Provider reports" },
      { href: "/admin/messages", label: "Chat safety" },
    ],
  },
  { label: "Refunds", count: "refunds", pages: [{ href: "/admin/refunds", label: "Refunds" }] },
  {
    label: "People",
    pages: [
      { href: "/admin/users", label: "Users" },
      { href: "/admin/team", label: "Admin team" },
    ],
  },
  {
    label: "Activity",
    pages: [
      { href: "/admin/activity", label: "Audit log" },
      { href: "/admin/bookings", label: "Bookings & payments" },
      { href: "/admin/notifications", label: "Notifications" },
      { href: "/admin/settings", label: "Settings" },
    ],
  },
];

export function isAdminPage(page: AdminPage, pathname: string): boolean {
  if (page.href === "/admin") return pathname === "/admin";
  return pathname === page.href || pathname.startsWith(`${page.href}/`);
}
