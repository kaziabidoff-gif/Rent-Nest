import type { PrismaClient } from "@prisma/client";

/** Where each kind of notification leads. The same kind reaches guests and hosts, so it depends on who is asking. */
type Subject = { relatedEntityType: string | null; relatedEntityId: string | null };
type ListingFact = { listingType: string; status: string };
export type LinkFacts = {
  /** Bookings, inquiries and visits where the person asking is the customer. */
  asCustomer: Set<string>;
  listings: Map<string, ListingFact>;
};

const DETAIL_PAGES: Record<string, string> = {
  BOOKING: "bookings",
  INQUIRY: "inquiries",
  VISIT: "visits",
};
const EDIT_PAGES: Record<string, string> = {
  LONG_TERM: "listings",
  SHORT_TERM: "venues",
  EXPERIENCE: "experiences",
};
const FIXED_PAGES: Record<string, string> = {
  REVIEW: "/dashboard/reviews",
  REMINDER: "/dashboard/reminders",
  USER: "/dashboard/profile",
  LISTING_AVAILABILITY: "/host/listings",
};

export function notificationPath(
  { relatedEntityType: type, relatedEntityId: id }: Subject,
  facts: LinkFacts,
): string | null {
  if (!type) return null;
  if (FIXED_PAGES[type]) return FIXED_PAGES[type];
  // Admins hear of a new application without an id; applicants hear about their own.
  if (type === "PROVIDER_PROFILE") return id ? "/host/apply" : "/admin/hosts";
  if (!id) return null;
  if (DETAIL_PAGES[type]) {
    const side = facts.asCustomer.has(id) ? "" : "/provider";
    return `${side}/${DETAIL_PAGES[type]}/${id}`;
  }
  const listing = type === "LISTING" ? facts.listings.get(id) : undefined;
  if (!listing) return null;
  if (listing.status === "PUBLISHED") return `/listings/${id}`;
  return `/host/${EDIT_PAGES[listing.listingType]}/${id}/edit`;
}

/** Adds `path` to each of the person's notifications, asking the database once per kind. */
export async function withPaths<Row extends Subject>(
  database: PrismaClient,
  userId: string,
  rows: Row[],
) {
  const idsOf = (type: string) =>
    rows.flatMap((row) => (row.relatedEntityType === type ? (row.relatedEntityId ?? []) : []));
  const mine = async (
    type: string,
    find: (query: {
      where: { id: { in: string[] }; customerId: string };
      select: { id: true };
    }) => Promise<Array<{ id: string }>>,
  ) => {
    const ids = idsOf(type);
    if (!ids.length) return [];
    return find({ where: { id: { in: ids }, customerId: userId }, select: { id: true } });
  };
  const listingIds = idsOf("LISTING");
  const [bookings, inquiries, visits, listings] = await Promise.all([
    mine("BOOKING", (query) => database.booking.findMany(query)),
    mine("INQUIRY", (query) => database.rentalInquiry.findMany(query)),
    mine("VISIT", (query) => database.propertyVisit.findMany(query)),
    listingIds.length
      ? database.listing.findMany({
          where: { id: { in: listingIds } },
          select: { id: true, listingType: true, status: true },
        })
      : [],
  ]);
  const facts: LinkFacts = {
    asCustomer: new Set([...bookings, ...inquiries, ...visits].map((row) => row.id)),
    listings: new Map(listings.map((listing) => [listing.id, listing])),
  };
  return rows.map((row) => ({ ...row, path: notificationPath(row, facts) }));
}
