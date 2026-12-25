import { clerkMiddleware } from "@clerk/nextjs/server";

/**
 * Next.js 16 "proxy" (formerly middleware). It only makes Clerk's server helpers such as `auth()`
 * available to server components (used by `/` to tell signed-in visitors from signed-out ones).
 * It protects nothing by itself: pages guide users, and the API enforces every permission.
 */
// The publishable key is public by design. Accept either variable name so hosts that refuse a
// NEXT_PUBLIC_ name for it can still supply CLERK_PUBLISHABLE_KEY.
const publishableKey =
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY;

export default clerkMiddleware({ publishableKey });

export const config = {
  matcher: [
    // Skip Next internals and static files, unless they appear in search params.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
