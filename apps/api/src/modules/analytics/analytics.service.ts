import {
  BookingStatus,
  InquiryStatus,
  ListingStatus,
  Prisma,
  ProviderVerificationStatus,
  ReviewModerationStatus,
  VisitStatus,
  type ListingType,
  type PrismaClient,
} from "@prisma/client";
import { ListingServiceError } from "../../core/errors";
import {
  ANALYTICS_TIME_ZONE,
  DAY_MS,
  dhakaDate,
  dhakaMidnight,
  type AnalyticsFilters,
  type AnalyticsRange,
  type ProviderPage,
} from "./analytics.validation";

/**
 * Provider analytics for admins. Metric definitions (kept in one place so the dashboard and CSV agree):
 * - Listings: current status of every listing matching the provider/type filters (not limited by date);
 *   `newInRange` counts listings created in the range.
 * - Bookings, inquiries, visits, reviews and favourites: records *created* in the range, on matching listings.
 *   Visits are linked to a listing through their inquiry (`PropertyVisit.providerId` is a User, not a profile).
 * - Gross booking value (BDT): sum of `Booking.totalPrice` for CONFIRMED and COMPLETED bookings. Pending,
 *   awaiting-payment, rejected, cancelled and expired bookings are excluded.
 * - Booking conversion rate: (CONFIRMED + COMPLETED) / all bookings, as a fraction 0–1 (null when no bookings).
 * - Reviews and average rating: only publicly visible reviews (published, visible, not deleted), the same rule
 *   as the public listing review summary.
 *
 * Rows are loaded with typed Prisma queries and aggregated in memory. The range is capped at 366 days
 * (see validation.ts), which keeps one report to about a year of rows.
 */

export const GROSS_VALUE_STATUSES: readonly BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.COMPLETED,
];
const PUBLIC_REVIEW_WHERE = {
  moderationStatus: ReviewModerationStatus.PUBLISHED,
  isVisible: true,
  deletedAt: null,
} as const;
const ZERO = new Prisma.Decimal(0);

export type ListingRow = { id: string; providerId: string; status: ListingStatus; createdAt: Date };
export type BookingRow = {
  listingId: string;
  status: BookingStatus;
  totalPrice: Prisma.Decimal;
  createdAt: Date;
};
export type InquiryRow = { listingId: string; status: InquiryStatus; createdAt: Date };
export type VisitRow = { status: VisitStatus; createdAt: Date; inquiry: { listingId: string } };
export type ReviewRow = { listingId: string; rating: number; createdAt: Date };
export type FavouriteRow = { listingId: string; createdAt: Date };
export type AnalyticsData = {
  listings: ListingRow[];
  bookings: BookingRow[];
  inquiries: InquiryRow[];
  visits: VisitRow[];
  reviews: ReviewRow[];
  favourites: FavouriteRow[];
};

export type ProviderProfileRow = {
  id: string;
  businessName: string | null;
  verificationStatus: ProviderVerificationStatus;
  user: { firstName: string; lastName: string | null; email: string };
};

// ---------- Small helpers ----------

function zeroCounts<T extends string>(values: readonly T[]): Record<T, number> {
  return Object.fromEntries(values.map((value) => [value, 0])) as Record<T, number>;
}

function countBy<T extends string>(
  values: readonly T[],
  rows: ReadonlyArray<{ status: T }>,
): Record<T, number> {
  const counts = zeroCounts(values);
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

const money = (value: Prisma.Decimal) => value.toFixed(2);
const inRange = (date: Date, range: AnalyticsRange) =>
  date >= range.start && date < range.endExclusive;
const isGrossValue = (status: BookingStatus) => GROSS_VALUE_STATUSES.includes(status);

export function averageRating(sum: number, count: number): number | null {
  return count === 0 ? null : Math.round((sum / count) * 100) / 100;
}

export function conversionRate(converted: number, total: number): number | null {
  return total === 0 ? null : Math.round((converted / total) * 10_000) / 10_000;
}

export function grossBookingValue(
  bookings: ReadonlyArray<Pick<BookingRow, "status" | "totalPrice">>,
): Prisma.Decimal {
  return bookings.reduce(
    (sum, booking) => (isGrossValue(booking.status) ? sum.plus(booking.totalPrice) : sum),
    ZERO,
  );
}

export function serializeRange(range: AnalyticsRange) {
  return {
    period: range.period,
    from: range.from,
    to: range.to,
    granularity: range.granularity,
    timeZone: ANALYTICS_TIME_ZONE,
  };
}

// ---------- Time buckets ----------

export type Bucket = { start: string; end: string; startMs: number; endMs: number };

function nextDay(date: string) {
  return dhakaDate(new Date(dhakaMidnight(date)!.getTime() + DAY_MS));
}

/**
 * Splits the range into consecutive buckets that cover it exactly: one per day, one per 7 days counted from
 * `from` (the last block may be shorter), or one per calendar month (the first and last may be partial).
 */
export function buildBuckets(range: AnalyticsRange): Bucket[] {
  const buckets: Bucket[] = [];
  let start = range.from;
  while (start <= range.to) {
    let endExclusive: string;
    if (range.granularity === "day") endExclusive = nextDay(start);
    else if (range.granularity === "week")
      endExclusive = dhakaDate(new Date(dhakaMidnight(start)!.getTime() + 7 * DAY_MS));
    else {
      const [y, m] = start.split("-").map(Number) as [number, number];
      endExclusive = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
    }
    if (endExclusive > nextDay(range.to)) endExclusive = nextDay(range.to);
    const endMs = dhakaMidnight(endExclusive)!.getTime();
    buckets.push({
      start,
      end: dhakaDate(new Date(endMs - 1)),
      startMs: dhakaMidnight(start)!.getTime(),
      endMs,
    });
    start = endExclusive;
  }
  return buckets;
}

/** Index of the bucket containing the instant, or -1 when it is outside the range. */
export function bucketIndex(buckets: readonly Bucket[], instant: Date): number {
  const time = instant.getTime();
  let low = 0;
  let high = buckets.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const bucket = buckets[mid]!;
    if (time < bucket.startMs) high = mid - 1;
    else if (time >= bucket.endMs) low = mid + 1;
    else return mid;
  }
  return -1;
}

export function buildTrends(data: AnalyticsData, range: AnalyticsRange) {
  const buckets = buildBuckets(range);
  const points = buckets.map((bucket) => ({
    start: bucket.start,
    end: bucket.end,
    newListings: 0,
    bookings: 0,
    grossValue: ZERO,
    inquiries: 0,
    visits: 0,
    reviews: 0,
    ratingSum: 0,
    favourites: 0,
  }));
  const at = (date: Date) => points[bucketIndex(buckets, date)];
  for (const row of data.listings) {
    const point = at(row.createdAt);
    if (point) point.newListings += 1;
  }
  for (const row of data.bookings) {
    const point = at(row.createdAt);
    if (!point) continue;
    point.bookings += 1;
    if (isGrossValue(row.status)) point.grossValue = point.grossValue.plus(row.totalPrice);
  }
  for (const row of data.inquiries) {
    const point = at(row.createdAt);
    if (point) point.inquiries += 1;
  }
  for (const row of data.visits) {
    const point = at(row.createdAt);
    if (point) point.visits += 1;
  }
  for (const row of data.reviews) {
    const point = at(row.createdAt);
    if (point) {
      point.reviews += 1;
      point.ratingSum += row.rating;
    }
  }
  for (const row of data.favourites) {
    const point = at(row.createdAt);
    if (point) point.favourites += 1;
  }
  return points.map(({ grossValue, ratingSum, ...point }) => ({
    ...point,
    grossBookingValue: money(grossValue),
    averageRating: averageRating(ratingSum, point.reviews),
  }));
}

// ---------- Overview ----------

export function buildOverview(data: AnalyticsData, filters: AnalyticsFilters) {
  const { range } = filters;
  const bookingsByStatus = countBy(Object.values(BookingStatus), data.bookings);
  const ratingSum = data.reviews.reduce((sum, review) => sum + review.rating, 0);
  return {
    range: serializeRange(range),
    filters: { providerId: filters.providerId ?? null, listingType: filters.listingType ?? null },
    currency: "BDT",
    listings: {
      total: data.listings.length,
      byStatus: countBy(Object.values(ListingStatus), data.listings),
      newInRange: data.listings.filter((row) => inRange(row.createdAt, range)).length,
    },
    bookings: {
      total: data.bookings.length,
      byStatus: bookingsByStatus,
      grossBookingValue: money(grossBookingValue(data.bookings)),
      conversionRate: conversionRate(
        bookingsByStatus.CONFIRMED + bookingsByStatus.COMPLETED,
        data.bookings.length,
      ),
    },
    inquiries: {
      total: data.inquiries.length,
      byStatus: countBy(Object.values(InquiryStatus), data.inquiries),
    },
    visits: {
      total: data.visits.length,
      byStatus: countBy(Object.values(VisitStatus), data.visits),
    },
    reviews: {
      total: data.reviews.length,
      averageRating: averageRating(ratingSum, data.reviews.length),
    },
    favourites: { total: data.favourites.length },
    trends: buildTrends(data, range),
  };
}

// ---------- Provider performance ----------

export type ProviderAnalyticsRow = {
  providerId: string;
  providerName: string;
  email: string;
  verificationStatus: ProviderVerificationStatus;
  listings: { total: number; published: number };
  bookings: { total: number; confirmed: number; completed: number };
  grossBookingValue: string;
  conversionRate: number | null;
  inquiries: number;
  visits: { total: number; completed: number };
  reviews: { total: number; averageRating: number | null };
  favourites: number;
};

export function providerDisplayName(profile: ProviderProfileRow): string {
  const fullName = [profile.user.firstName, profile.user.lastName].filter(Boolean).join(" ").trim();
  return profile.businessName?.trim() || fullName || profile.user.email;
}

/**
 * One row per provider, including providers whose listings had no activity in the range (all zeros).
 * Sorted by gross booking value, then bookings, then name, so the order is stable between pages.
 */
export function buildProviderRows(
  data: AnalyticsData,
  profiles: readonly ProviderProfileRow[],
): ProviderAnalyticsRow[] {
  type Acc = {
    listings: number;
    published: number;
    bookings: number;
    confirmed: number;
    completed: number;
    gross: Prisma.Decimal;
    inquiries: number;
    visits: number;
    completedVisits: number;
    reviews: number;
    ratingSum: number;
    favourites: number;
  };
  const accs = new Map<string, Acc>(
    profiles.map((profile) => [
      profile.id,
      {
        listings: 0,
        published: 0,
        bookings: 0,
        confirmed: 0,
        completed: 0,
        gross: ZERO,
        inquiries: 0,
        visits: 0,
        completedVisits: 0,
        reviews: 0,
        ratingSum: 0,
        favourites: 0,
      },
    ]),
  );
  const providerOfListing = new Map(
    data.listings.map((listing) => [listing.id, listing.providerId]),
  );
  const accFor = (listingId: string) => {
    const providerId = providerOfListing.get(listingId);
    return providerId ? accs.get(providerId) : undefined;
  };

  for (const listing of data.listings) {
    const acc = accs.get(listing.providerId);
    if (!acc) continue;
    acc.listings += 1;
    if (listing.status === ListingStatus.PUBLISHED) acc.published += 1;
  }
  for (const booking of data.bookings) {
    const acc = accFor(booking.listingId);
    if (!acc) continue;
    acc.bookings += 1;
    if (booking.status === BookingStatus.CONFIRMED) acc.confirmed += 1;
    if (booking.status === BookingStatus.COMPLETED) acc.completed += 1;
    if (isGrossValue(booking.status)) acc.gross = acc.gross.plus(booking.totalPrice);
  }
  for (const inquiry of data.inquiries) {
    const acc = accFor(inquiry.listingId);
    if (acc) acc.inquiries += 1;
  }
  for (const visit of data.visits) {
    const acc = accFor(visit.inquiry.listingId);
    if (!acc) continue;
    acc.visits += 1;
    if (visit.status === VisitStatus.COMPLETED) acc.completedVisits += 1;
  }
  for (const review of data.reviews) {
    const acc = accFor(review.listingId);
    if (acc) {
      acc.reviews += 1;
      acc.ratingSum += review.rating;
    }
  }
  for (const favourite of data.favourites) {
    const acc = accFor(favourite.listingId);
    if (acc) acc.favourites += 1;
  }

  const rows = profiles.map((profile) => {
    const acc = accs.get(profile.id)!;
    return {
      sortGross: acc.gross,
      row: {
        providerId: profile.id,
        providerName: providerDisplayName(profile),
        email: profile.user.email,
        verificationStatus: profile.verificationStatus,
        listings: { total: acc.listings, published: acc.published },
        bookings: { total: acc.bookings, confirmed: acc.confirmed, completed: acc.completed },
        grossBookingValue: money(acc.gross),
        conversionRate: conversionRate(acc.confirmed + acc.completed, acc.bookings),
        inquiries: acc.inquiries,
        visits: { total: acc.visits, completed: acc.completedVisits },
        reviews: { total: acc.reviews, averageRating: averageRating(acc.ratingSum, acc.reviews) },
        favourites: acc.favourites,
      } satisfies ProviderAnalyticsRow,
    };
  });
  rows.sort(
    (a, b) =>
      b.sortGross.comparedTo(a.sortGross) ||
      b.row.bookings.total - a.row.bookings.total ||
      a.row.providerName.localeCompare(b.row.providerName) ||
      a.row.providerId.localeCompare(b.row.providerId),
  );
  return rows.map(({ row }) => row);
}

// ---------- CSV ----------

/**
 * One RFC 4180 cell. Text that a spreadsheet would run as a formula (starting with =, +, -, @, tab or CR) gets
 * a leading apostrophe; cells with commas, quotes, line breaks or edge spaces are quoted with "" escaping.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export const PROVIDER_CSV_HEADERS = [
  "Provider ID",
  "Provider",
  "Email",
  "Verification status",
  "Listings",
  "Published listings",
  "Bookings",
  "Confirmed bookings",
  "Completed bookings",
  "Gross booking value (BDT)",
  "Booking conversion rate (%)",
  "Inquiries",
  "Visits",
  "Completed visits",
  "Reviews",
  "Average rating",
  "Favourites",
] as const;

/** CSV with a UTF-8 byte-order mark so Excel shows Bangla names correctly; lines end with CRLF. */
export function providerRowsToCsv(rows: readonly ProviderAnalyticsRow[]): string {
  const lines = [PROVIDER_CSV_HEADERS.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.providerId,
        row.providerName,
        row.email,
        row.verificationStatus,
        row.listings.total,
        row.listings.published,
        row.bookings.total,
        row.bookings.confirmed,
        row.bookings.completed,
        row.grossBookingValue,
        row.conversionRate === null ? null : Math.round(row.conversionRate * 10_000) / 100,
        row.inquiries,
        row.visits.total,
        row.visits.completed,
        row.reviews.total,
        row.reviews.averageRating,
        row.favourites,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function csvFilename(filters: AnalyticsFilters): string {
  const type = filters.listingType ? `-${filters.listingType.toLowerCase().replace("_", "-")}` : "";
  return `provider-analytics-${filters.range.from}-to-${filters.range.to}${type}.csv`;
}

// ---------- Database access ----------

/** The client is passed in (the router supplies the shared one), so this file has no database side effects on import. */
export function createAnalyticsService(database: PrismaClient) {
  async function assertProviderExists(providerId: string | undefined) {
    if (!providerId) return;
    const profile = await database.providerProfile.findUnique({
      where: { id: providerId },
      select: { id: true },
    });
    if (!profile) throw new ListingServiceError(404, "PROVIDER_NOT_FOUND", "Provider not found.");
  }

  async function load(filters: AnalyticsFilters): Promise<AnalyticsData> {
    const listingWhere: Prisma.ListingWhereInput = {
      ...(filters.providerId ? { providerId: filters.providerId } : {}),
      ...(filters.listingType ? { listingType: filters.listingType as ListingType } : {}),
    };
    const createdAt = { gte: filters.range.start, lt: filters.range.endExclusive };
    const [listings, bookings, inquiries, visits, reviews, favourites] = await Promise.all([
      database.listing.findMany({
        where: listingWhere,
        select: { id: true, providerId: true, status: true, createdAt: true },
      }),
      database.booking.findMany({
        where: { createdAt, listing: listingWhere },
        select: { listingId: true, status: true, totalPrice: true, createdAt: true },
      }),
      database.rentalInquiry.findMany({
        where: { createdAt, listing: listingWhere },
        select: { listingId: true, status: true, createdAt: true },
      }),
      database.propertyVisit.findMany({
        where: { createdAt, inquiry: { listing: listingWhere } },
        select: { status: true, createdAt: true, inquiry: { select: { listingId: true } } },
      }),
      database.review.findMany({
        where: { createdAt, ...PUBLIC_REVIEW_WHERE, listing: listingWhere },
        select: { listingId: true, rating: true, createdAt: true },
      }),
      database.favorite.findMany({
        where: { createdAt, listing: listingWhere },
        select: { listingId: true, createdAt: true },
      }),
    ]);
    return { listings, bookings, inquiries, visits, reviews, favourites };
  }

  /** Providers that own at least one matching listing, plus the filtered provider even if it has none. */
  async function providerRows(filters: AnalyticsFilters) {
    await assertProviderExists(filters.providerId);
    const data = await load(filters);
    const ids = new Set(data.listings.map((listing) => listing.providerId));
    if (filters.providerId) ids.add(filters.providerId);
    const profiles =
      ids.size === 0
        ? []
        : await database.providerProfile.findMany({
            where: { id: { in: [...ids] } },
            select: {
              id: true,
              businessName: true,
              verificationStatus: true,
              user: { select: { firstName: true, lastName: true, email: true } },
            },
          });
    return buildProviderRows(data, profiles);
  }

  return {
    async overview(filters: AnalyticsFilters) {
      await assertProviderExists(filters.providerId);
      return buildOverview(await load(filters), filters);
    },

    async providers(filters: AnalyticsFilters, page: ProviderPage) {
      const rows = await providerRows(filters);
      const offset = (page.page - 1) * page.limit;
      return {
        range: serializeRange(filters.range),
        data: rows.slice(offset, offset + page.limit),
        pagination: {
          page: page.page,
          limit: page.limit,
          total: rows.length,
          totalPages: Math.ceil(rows.length / page.limit),
        },
      };
    },

    async providersCsv(filters: AnalyticsFilters) {
      return {
        filename: csvFilename(filters),
        csv: providerRowsToCsv(await providerRows(filters)),
      };
    },
  };
}
