"use client";

import { usePathname, useRouter } from "next/navigation";
import { type Listing } from "@/features/listings/listings.types";
import { useT } from "@/shared/i18n/provider";
import { useFavourites } from "./favourites-provider";

/**
 * Heart toggle for a listing. `icon` is the round overlay used on cards; `labelled` adds text for
 * the detail page. Signed-out visitors are sent to sign in and returned to the current page.
 */
export function FavouriteButton({
  listing,
  variant = "icon",
}: {
  listing: Listing;
  variant?: "icon" | "labelled";
}) {
  const { authLoaded, isSignedIn, isSaved, isPending, toggle, state } = useFavourites();
  const router = useRouter();
  const { t } = useT();
  const pathname = usePathname();
  // Signed-out visitors always see the unsaved "Save" state; only the signed-in owner's loaded list can mark it saved.
  const saved = isSignedIn && isSaved(listing.id);
  // Disabled while Clerk is still loading (sign-in state unknown) and, when signed in, while favourites load or a change is in flight.
  const busy = !authLoaded || (isSignedIn && (state !== "ready" || isPending(listing.id)));
  const label = saved
    ? `Remove “${listing.title}” from favourites`
    : `Save “${listing.title}” to favourites`;

  function onClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!authLoaded) return;
    if (!isSignedIn) {
      router.push(`/sign-in?redirect_url=${encodeURIComponent(pathname || "/listings")}`);
      return;
    }
    void toggle(listing);
  }

  return (
    <button
      type="button"
      className={`favourite-button ${variant}${saved ? " saved" : ""}`}
      aria-pressed={saved}
      aria-label={variant === "icon" ? label : undefined}
      title={label}
      disabled={busy}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path d="M12 20.5s-7.5-4.6-9.3-9.3C1.4 7.9 3.6 4.5 7 4.5c2 0 3.5 1.1 5 3 1.5-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.7-1.8 4.7-9.3 9.3-9.3 9.3z" />
      </svg>
      {variant === "labelled" && <span>{t(saved ? "fav.saved" : "fav.save")}</span>}
    </button>
  );
}
