"use client";

import Link from "next/link";
import { useHostListings } from "../../features/host/components/host-listings";
import { StatusBadge } from "../../features/host/components/listing-row";
import { EmptyState, ErrorState, Skeleton } from "../../shared/ui/states";
import { useT } from "../../shared/i18n/provider";

const EDIT_AREA = {
  SHORT_TERM: "venues",
  EXPERIENCE: "experiences",
  LONG_TERM: "listings",
} as const;

/** Host overview: the listings that need the host's attention (drafts and rejections), with links to fix them. */
export default function HostOverviewPage() {
  const { t } = useT();
  const { listings, status, retry } = useHostListings();
  const needs = listings.filter(
    (listing) => listing.status === "DRAFT" || listing.status === "REJECTED",
  );
  const editHref = (listing: (typeof listings)[number]) =>
    `/host/${EDIT_AREA[listing.listingType]}/${listing.id}/edit`;

  return (
    <main className="host-overview">
      <h2>{t("host.attention.title")}</h2>
      {status === "loading" && <Skeleton height={64} />}
      {status === "error" && <ErrorState onRetry={retry} />}
      {status === "ready" && needs.length === 0 && (
        <EmptyState
          title={t("host.attention.empty")}
          action={{ label: t("tab.listings"), href: "/host/listings" }}
        />
      )}
      {status === "ready" && needs.length > 0 && (
        <ul className="attention-list">
          {needs.map((listing) => (
            <li key={listing.id}>
              <StatusBadge status={listing.status} />
              <span>{listing.title}</span>
              <Link href={editHref(listing)}>{t("host.attention.edit")}</Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
