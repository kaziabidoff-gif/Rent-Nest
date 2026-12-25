"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { adminApi, formatDate, fullName } from "@/features/admin/admin.api";
import {
  LoadState,
  PageHead,
  Pager,
  Segmented,
  StatusBadge,
} from "@/features/admin/components/admin-ui";
import { LISTING_TYPE_LABELS } from "@/features/listings/listing-format";
import { useAdminData } from "@/features/admin/components/use-admin-data";

type StatusFilter =
  "PENDING_REVIEW" | "CHANGES" | "PUBLISHED" | "HIDDEN" | "REJECTED" | "DRAFT" | "ARCHIVED" | "ALL";
const STATUSES: Array<[StatusFilter, string]> = [
  ["PENDING_REVIEW", "To review"],
  ["CHANGES", "Changes to approve"],
  ["PUBLISHED", "Live"],
  ["HIDDEN", "Hidden"],
  ["REJECTED", "Rejected"],
  ["DRAFT", "Drafts"],
  ["ARCHIVED", "Archived"],
  ["ALL", "All"],
];

function ListingsQueue() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const status = (STATUSES.find(([value]) => value === params.get("status"))?.[0] ??
    "ALL") as StatusFilter;
  const type = params.get("type") ?? "";
  const q = params.get("q") ?? "";
  const page = Number(params.get("page") ?? "1") || 1;
  const [search, setSearch] = useState(q);

  const { data, error, loading, reload } = useAdminData(
    `listings:${status}:${type}:${q}:${page}`,
    (token) =>
      adminApi.listings(token, {
        // "Changes to approve" is not a status: these homes stay live while they wait.
        ...(status === "CHANGES" ? { changes: "true" } : { status }),
        type,
        q,
        page,
      }),
  );

  function update(changes: Record<string, string | number | undefined>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries({ page: undefined, ...changes })) {
      if (value === undefined || value === "") next.delete(key);
      else next.set(key, String(value));
    }
    router.replace(`${pathname}?${next.toString()}`);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update({ q: search.trim() });
  }

  return (
    <>
      <PageHead eyebrow="Moderation" title="Listings" />
      <div className="admin-toolbar">
        <Segmented
          label="Listing status"
          value={status}
          options={STATUSES}
          onChange={(value) => update({ status: value })}
        />
        <form className="admin-search" onSubmit={submitSearch} role="search">
          <label className="sr-only" htmlFor="listing-search">
            Search listings
          </label>
          <input
            id="listing-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Title, city or area"
            maxLength={100}
          />
          <select
            aria-label="Listing type"
            value={type}
            onChange={(event) => update({ type: event.target.value })}
          >
            <option value="">All types</option>
            <option value="LONG_TERM">Long-term homes</option>
            <option value="SHORT_TERM">Short-term stays &amp; venues</option>
            <option value="EXPERIENCE">Experiences</option>
          </select>
          <button className="button" type="submit">
            Search
          </button>
        </form>
      </div>
      <LoadState loading={loading} error={error} onRetry={reload} empty={data?.data.length === 0}>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Provider</th>
                <th>Status</th>
                <th>Price</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {data?.data.map((listing) => (
                <tr key={listing.id}>
                  <td>
                    <Link className="admin-row-title" href={`/admin/listings/${listing.id}`}>
                      {listing.title}
                    </Link>
                    <span className="admin-sub">
                      {LISTING_TYPE_LABELS[listing.listingType]} ·{" "}
                      {listing.propertyType.toLowerCase()} ·{" "}
                      {listing.area ? `${listing.area}, ` : ""}
                      {listing.city} · {listing._count.media} media
                    </span>
                  </td>
                  <td>
                    <Link href={`/admin/users/${listing.provider.user.id}`}>
                      {listing.provider.businessName || fullName(listing.provider.user)}
                    </Link>
                    <span className="admin-sub">
                      <StatusBadge value={listing.provider.verificationStatus} />
                    </span>
                  </td>
                  <td>
                    <StatusBadge value={listing.status} />
                  </td>
                  <td>
                    {listing.currency} {listing.price.toLocaleString("en-US")}
                  </td>
                  <td>{formatDate(listing.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager pagination={data?.pagination} onPage={(next) => update({ page: next })} />
      </LoadState>
    </>
  );
}

export default function AdminListingsPage() {
  return (
    <Suspense fallback={<p className="admin-state">Loading…</p>}>
      <ListingsQueue />
    </Suspense>
  );
}
