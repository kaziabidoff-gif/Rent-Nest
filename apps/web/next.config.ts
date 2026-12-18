import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Spec 11: the host area lives under /host and saved places under the customer dashboard.
  // `permanent: true` answers with a 308 so bookmarks and search engines follow the move.
  async redirects() {
    return [
      { source: "/favourites", destination: "/dashboard/saved", permanent: true },
      { source: "/dashboard/listings", destination: "/host/listings", permanent: true },
      { source: "/admin/providers", destination: "/admin/hosts", permanent: true },
      { source: "/provider/venues", destination: "/host/venues", permanent: true },
      { source: "/provider/venues/:path*", destination: "/host/venues/:path*", permanent: true },
    ];
  },
};
export default nextConfig;
