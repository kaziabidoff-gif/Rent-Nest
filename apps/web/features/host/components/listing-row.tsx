import type { Listing, ListingStatus } from "../../listings/api";
import { STATUS_LABELS } from "../../listings/listing-format";

const HELP: Record<ListingStatus, string> = {
  DRAFT: "Only you can see this. Finish it and submit it for review.",
  PENDING_REVIEW: "An admin is reviewing this listing. You will be notified.",
  PUBLISHED: "Live in search and on the map.",
  REJECTED: "Not approved. Fix what the admin noted and resubmit.",
  ARCHIVED: "Hidden from search. Nobody can book it.",
};

/** One status badge set for every host listing list (audit P4/P8). */
export function StatusBadge({ status }: { status: ListingStatus }) {
  return (
    <span className={`status-badge status-${status.toLowerCase()}`}>{STATUS_LABELS[status]}</span>
  );
}

/** The shared row used by both host lists: badge with helper text, title, details and row actions. */
export function ListingRow({
  listing,
  children,
  actions,
}: {
  listing: Listing;
  children: React.ReactNode;
  actions: React.ReactNode;
}) {
  return (
    <li className="venue-row panel">
      <div>
        <StatusBadge status={listing.status} />
        <p className="muted status-help">{HELP[listing.status]}</p>
        <h2>{listing.title}</h2>
        {children}
      </div>
      <div className="venue-actions">{actions}</div>
    </li>
  );
}
