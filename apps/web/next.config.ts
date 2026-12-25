import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Spec 11: the host area lives under /host and saved places under the customer dashboard.
  // `permanent: true` answers with a 308 so bookmarks and search engines follow the move.
  async redirects() {
    return [
      { source: "/favourites", destination: "/dashboard/saved", permanent: true },
      { source: "/dashboard/listings", destination: "/host/listings", permanent: true },
      // The map and commute matching are part of search now. Extra query values are passed on.
      { source: "/map", destination: "/listings?view=map", permanent: true },
      { source: "/matching", destination: "/listings?type=LONG_TERM", permanent: true },
      { source: "/admin/providers", destination: "/admin/hosts", permanent: true },
      { source: "/provider/venues", destination: "/host/venues", permanent: true },
      { source: "/provider/venues/:path*", destination: "/host/venues/:path*", permanent: true },
      // One route tree per role: customer lists under /dashboard, provider lists under /host.
      // Detail pages (/bookings/:id, /inquiries/:id, /visits/:id and their /provider/* twins) are unchanged.
      { source: "/bookings", destination: "/dashboard/bookings", permanent: true },
      { source: "/inquiries", destination: "/dashboard/inquiries", permanent: true },
      { source: "/visits", destination: "/dashboard/visits", permanent: true },
      { source: "/provider/bookings", destination: "/host/bookings", permanent: true },
      { source: "/provider/inquiries", destination: "/host/inquiries", permanent: true },
      { source: "/provider/visits", destination: "/host/visits", permanent: true },
    ];
  },
};
export default nextConfig;
