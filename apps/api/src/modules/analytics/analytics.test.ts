import test from "node:test";
import assert from "node:assert/strict";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { Prisma, type PrismaClient } from "@prisma/client";
import { ValidationError } from "../../core/errors";
import { parseAnalyticsQuery, parseProviderPage } from "./analytics.validation";
import {
  buildBuckets,
  bucketIndex,
  buildOverview,
  buildProviderRows,
  csvCell,
  grossBookingValue,
  providerRowsToCsv,
  type AnalyticsData,
  type ProviderProfileRow,
} from "./analytics.service";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

// 12:00 in Dhaka on 2026-12-20.
const NOW = new Date("2026-12-20T06:00:00Z");
const P1 = "d1000000-0000-4000-8000-000000000001";
const P2 = "d1000000-0000-4000-8000-000000000002";
const P3 = "d1000000-0000-4000-8000-000000000003";
const L1 = "b1000000-0000-4000-8000-000000000001"; // P1 long-term, published
const L2 = "b1000000-0000-4000-8000-000000000002"; // P1 short-term, draft
const L3 = "b1000000-0000-4000-8000-000000000003"; // P2 short-term, published
const dec = (value: string) => new Prisma.Decimal(value);
const at = (iso: string) => new Date(iso);

function issues(run: () => unknown) {
  try {
    run();
  } catch (error) {
    if (error instanceof ValidationError) return error.details.map((issue) => issue.field);
    throw error;
  }
  assert.fail("expected a ValidationError");
}

// ---------- Validation ----------

test("defaults to the last 30 Dhaka days ending today, per day", () => {
  const { range } = parseAnalyticsQuery({}, NOW);
  assert.equal(range.period, "30d");
  assert.equal(range.from, "2026-11-21");
  assert.equal(range.to, "2026-12-20");
  assert.equal(range.granularity, "day");
  assert.equal(range.start.toISOString(), "2026-11-20T18:00:00.000Z");
  assert.equal(range.endExclusive.toISOString(), "2026-12-20T18:00:00.000Z");
});

test("presets resolve to the right dates and bucket sizes", () => {
  assert.deepEqual(
    (({ from, to, granularity }) => ({ from, to, granularity }))(
      parseAnalyticsQuery({ period: "7d" }, NOW).range,
    ),
    { from: "2026-12-14", to: "2026-12-20", granularity: "day" },
  );
  assert.deepEqual(
    (({ from, granularity }) => ({ from, granularity }))(
      parseAnalyticsQuery({ period: "90d" }, NOW).range,
    ),
    { from: "2026-09-22", granularity: "week" },
  );
  assert.deepEqual(
    (({ from, to, granularity }) => ({ from, to, granularity }))(
      parseAnalyticsQuery({ period: "12m" }, NOW).range,
    ),
    { from: "2026-01-01", to: "2026-12-20", granularity: "month" },
  );
});

test("'today' follows Dhaka time, not UTC", () => {
  // 19:00 UTC on the 20th is already 01:00 on the 21st in Dhaka.
  assert.equal(
    parseAnalyticsQuery({ period: "7d" }, at("2026-12-20T19:00:00Z")).range.to,
    "2026-12-21",
  );
});

test("custom ranges are validated", () => {
  const { range } = parseAnalyticsQuery(
    { period: "custom", from: "2026-12-01", to: "2026-12-07" },
    NOW,
  );
  assert.equal(range.start.toISOString(), "2026-11-30T18:00:00.000Z");
  assert.equal(range.endExclusive.toISOString(), "2026-12-07T18:00:00.000Z");
  assert.equal(
    parseAnalyticsQuery({ from: "2026-01-01", to: "2026-03-31" }, NOW).range.period,
    "custom",
    "from/to imply custom",
  );
  assert.equal(
    parseAnalyticsQuery({ from: "2026-01-01", to: "2026-03-31" }, NOW).range.granularity,
    "week",
    "90 days → weeks",
  );
  assert.equal(
    parseAnalyticsQuery({ from: "2026-01-01", to: "2026-06-30" }, NOW).range.granularity,
    "month",
    "over 92 days → months",
  );
  assert.deepEqual(
    issues(() => parseAnalyticsQuery({ period: "custom", from: "2026-12-01" }, NOW)),
    ["to"],
  );
  assert.deepEqual(
    issues(() =>
      parseAnalyticsQuery({ period: "custom", from: "2026-02-30", to: "2026-03-01" }, NOW),
    ),
    ["from"],
  );
  assert.deepEqual(
    issues(() =>
      parseAnalyticsQuery({ period: "custom", from: "2026-12-10", to: "2026-12-01" }, NOW),
    ),
    ["to"],
  );
  assert.deepEqual(
    issues(() =>
      parseAnalyticsQuery({ period: "custom", from: "2025-01-01", to: "2026-12-01" }, NOW),
    ),
    ["to"],
  );
  assert.deepEqual(
    issues(() => parseAnalyticsQuery({ period: "7d", from: "2026-12-01" }, NOW)),
    ["from"],
  );
});

test("rejects an unknown period, a non-UUID providerId, an unknown listingType and bad paging", () => {
  assert.deepEqual(
    issues(() =>
      parseAnalyticsQuery({ period: "1y", providerId: "abc", listingType: "HOTEL" }, NOW),
    ).sort(),
    ["listingType", "period", "providerId"],
  );
  assert.deepEqual(
    parseAnalyticsQuery({ providerId: P1, listingType: "SHORT_TERM" }, NOW).listingType,
    "SHORT_TERM",
  );
  assert.deepEqual(parseProviderPage({}), { page: 1, limit: 20 });
  assert.deepEqual(issues(() => parseProviderPage({ page: "0", limit: "101" })).sort(), [
    "limit",
    "page",
  ]);
});

// ---------- Buckets ----------

test("week buckets cover the range exactly, with a shorter last block", () => {
  assert.equal(
    buildBuckets(parseAnalyticsQuery({ from: "2026-12-01", to: "2026-12-17" }, NOW).range).length,
    17,
    "17 days → one bucket per day",
  );
  const weeks = buildBuckets(
    parseAnalyticsQuery({ from: "2026-11-01", to: "2026-12-10" }, NOW).range,
  );
  assert.deepEqual(
    weeks.map((bucket) => [bucket.start, bucket.end]),
    [
      ["2026-11-01", "2026-11-07"],
      ["2026-11-08", "2026-11-14"],
      ["2026-11-15", "2026-11-21"],
      ["2026-11-22", "2026-11-28"],
      ["2026-11-29", "2026-12-05"],
      ["2026-12-06", "2026-12-10"],
    ],
  );
});

test("month buckets are calendar months with partial edges", () => {
  const months = buildBuckets(
    parseAnalyticsQuery({ from: "2026-01-15", to: "2026-05-10" }, NOW).range,
  );
  assert.deepEqual(
    months.map((bucket) => [bucket.start, bucket.end]),
    [
      ["2026-01-15", "2026-01-31"],
      ["2026-02-01", "2026-02-28"],
      ["2026-03-01", "2026-03-31"],
      ["2026-04-01", "2026-04-30"],
      ["2026-05-01", "2026-05-10"],
    ],
  );
  const year = buildBuckets(parseAnalyticsQuery({ period: "12m" }, NOW).range);
  assert.equal(year.length, 12);
  assert.deepEqual(
    [year[0]!.start, year[11]!.start, year[11]!.end],
    ["2026-01-01", "2026-12-01", "2026-12-20"],
  );
});

test("an instant is bucketed by its Dhaka calendar day", () => {
  const buckets = buildBuckets(parseAnalyticsQuery({ period: "7d" }, NOW).range);
  assert.equal(
    bucketIndex(buckets, at("2026-12-13T17:59:59Z")),
    -1,
    "23:59 on the 13th in Dhaka is before the range",
  );
  assert.equal(
    bucketIndex(buckets, at("2026-12-13T18:00:00Z")),
    0,
    "00:00 on the 14th in Dhaka starts the range",
  );
  assert.equal(bucketIndex(buckets, at("2026-12-14T17:59:59Z")), 0, "23:59 on the 14th in Dhaka");
  assert.equal(bucketIndex(buckets, at("2026-12-14T18:00:00Z")), 1, "00:00 on the 15th in Dhaka");
  assert.equal(bucketIndex(buckets, at("2026-12-20T17:59:59Z")), 6);
  assert.equal(
    bucketIndex(buckets, at("2026-12-20T18:00:00Z")),
    -1,
    "00:00 on the 21st is after the range",
  );
});

// ---------- Maths ----------

const profiles: ProviderProfileRow[] = [
  {
    id: P1,
    businessName: "Lake Homes",
    verificationStatus: "VERIFIED",
    user: { firstName: "Rina", lastName: "Akter", email: "rina@test" },
  },
  {
    id: P2,
    businessName: null,
    verificationStatus: "VERIFIED",
    user: { firstName: "Karim", lastName: null, email: "karim@test" },
  },
  {
    id: P3,
    businessName: "  ",
    verificationStatus: "PENDING",
    user: { firstName: "", lastName: null, email: "new@test" },
  },
];

function sampleData(): AnalyticsData {
  return {
    listings: [
      { id: L1, providerId: P1, status: "PUBLISHED", createdAt: at("2026-12-15T04:00:00Z") },
      { id: L2, providerId: P1, status: "DRAFT", createdAt: at("2026-10-01T04:00:00Z") },
      { id: L3, providerId: P2, status: "PUBLISHED", createdAt: at("2026-12-16T04:00:00Z") },
    ],
    bookings: [
      {
        listingId: L1,
        status: "CONFIRMED",
        totalPrice: dec("1500.10"),
        createdAt: at("2026-12-15T05:00:00Z"),
      },
      {
        listingId: L1,
        status: "COMPLETED",
        totalPrice: dec("2000.20"),
        createdAt: at("2026-12-16T05:00:00Z"),
      },
      {
        listingId: L1,
        status: "CANCELLED",
        totalPrice: dec("9999.00"),
        createdAt: at("2026-12-16T06:00:00Z"),
      },
      {
        listingId: L3,
        status: "PENDING_PROVIDER",
        totalPrice: dec("800.00"),
        createdAt: at("2026-12-17T05:00:00Z"),
      },
      {
        listingId: L3,
        status: "AWAITING_PAYMENT",
        totalPrice: dec("700.00"),
        createdAt: at("2026-12-17T06:00:00Z"),
      },
    ],
    inquiries: [
      { listingId: L1, status: "PENDING", createdAt: at("2026-12-18T05:00:00Z") },
      { listingId: L1, status: "RESPONDED", createdAt: at("2026-12-18T06:00:00Z") },
    ],
    visits: [
      { status: "COMPLETED", createdAt: at("2026-12-19T05:00:00Z"), inquiry: { listingId: L1 } },
    ],
    reviews: [
      { listingId: L1, rating: 5, createdAt: at("2026-12-19T05:00:00Z") },
      { listingId: L1, rating: 4, createdAt: at("2026-12-19T06:00:00Z") },
      { listingId: L3, rating: 4, createdAt: at("2026-12-19T07:00:00Z") },
    ],
    favourites: [{ listingId: L3, createdAt: at("2026-12-20T05:00:00Z") }],
  };
}

test("gross booking value counts only CONFIRMED and COMPLETED, with exact decimals", () => {
  assert.equal(grossBookingValue(sampleData().bookings).toFixed(2), "3500.30");
  assert.equal(
    grossBookingValue([
      { status: "COMPLETED", totalPrice: dec("0.10") },
      { status: "CONFIRMED", totalPrice: dec("0.20") },
    ]).toFixed(2),
    "0.30",
  );
});

test("overview totals, rates, averages and trends", () => {
  const filters = parseAnalyticsQuery({ period: "7d" }, NOW);
  const overview = buildOverview(sampleData(), filters);
  assert.deepEqual(overview.listings, {
    total: 3,
    byStatus: {
      DRAFT: 1,
      PENDING_REVIEW: 0,
      PUBLISHED: 2,
      REJECTED: 0,
      ARCHIVED: 0,
      RENTED: 0,
      TAKEN_DOWN: 0,
      UNCONFIRMED: 0,
      HIDDEN: 0,
    },
    newInRange: 2,
  });
  assert.equal(overview.bookings.total, 5);
  assert.equal(overview.bookings.grossBookingValue, "3500.30");
  assert.equal(overview.bookings.conversionRate, 0.4);
  assert.equal(overview.bookings.byStatus.EXPIRED, 0);
  assert.equal(overview.inquiries.byStatus.RESPONDED, 1);
  assert.equal(overview.visits.byStatus.COMPLETED, 1);
  assert.deepEqual(overview.reviews, { total: 3, averageRating: 4.33 });
  assert.equal(overview.currency, "BDT");
  assert.equal(overview.trends.length, 7);
  const day15 = overview.trends.find((point) => point.start === "2026-12-15")!;
  assert.deepEqual(
    { newListings: day15.newListings, bookings: day15.bookings, gross: day15.grossBookingValue },
    { newListings: 1, bookings: 1, gross: "1500.10" },
  );
  const day19 = overview.trends.find((point) => point.start === "2026-12-19")!;
  assert.deepEqual(
    { visits: day19.visits, reviews: day19.reviews, averageRating: day19.averageRating },
    { visits: 1, reviews: 3, averageRating: 4.33 },
  );
  assert.equal(
    overview.trends.reduce((sum, point) => sum + point.bookings, 0),
    5,
    "every booking lands in exactly one bucket",
  );
});

test("zero state: no data gives zeros, null averages and an empty-but-complete trend", () => {
  const overview = buildOverview(
    { listings: [], bookings: [], inquiries: [], visits: [], reviews: [], favourites: [] },
    parseAnalyticsQuery({ period: "7d" }, NOW),
  );
  assert.equal(overview.bookings.grossBookingValue, "0.00");
  assert.equal(overview.bookings.conversionRate, null);
  assert.equal(overview.reviews.averageRating, null);
  assert.ok(Object.values(overview.listings.byStatus).every((count) => count === 0));
  assert.equal(overview.trends.length, 7);
  assert.ok(
    overview.trends.every(
      (point) =>
        point.bookings === 0 && point.grossBookingValue === "0.00" && point.averageRating === null,
    ),
  );
});

test("provider rows aggregate per provider, include inactive providers and sort by gross value", () => {
  const rows = buildProviderRows(sampleData(), profiles);
  assert.deepEqual(
    rows.map((row) => row.providerId),
    [P1, P2, P3],
  );
  const [p1, p2, p3] = rows;
  assert.deepEqual(p1, {
    providerId: P1,
    providerName: "Lake Homes",
    email: "rina@test",
    verificationStatus: "VERIFIED",
    listings: { total: 2, published: 1 },
    bookings: { total: 3, confirmed: 1, completed: 1 },
    grossBookingValue: "3500.30",
    conversionRate: 0.6667,
    inquiries: 2,
    visits: { total: 1, completed: 1 },
    reviews: { total: 2, averageRating: 4.5 },
    favourites: 0,
  });
  assert.equal(p2!.providerName, "Karim", "falls back to the owner's name");
  assert.equal(p2!.grossBookingValue, "0.00");
  assert.equal(p2!.conversionRate, 0);
  assert.equal(p2!.favourites, 1);
  assert.equal(
    p3!.providerName,
    "new@test",
    "falls back to email when there is no business or owner name",
  );
  assert.deepEqual(p3!.bookings, { total: 0, confirmed: 0, completed: 0 });
  assert.equal(p3!.conversionRate, null);
});

// ---------- CSV ----------

test("CSV cells are escaped and protected against formula injection", () => {
  assert.equal(csvCell("Lake Homes"), "Lake Homes");
  assert.equal(csvCell("Homes, Ltd"), '"Homes, Ltd"');
  assert.equal(csvCell('The "Best" Flats'), '"The ""Best"" Flats"');
  assert.equal(csvCell("line1\nline2"), '"line1\nline2"');
  assert.equal(csvCell('=HYPERLINK("http://x")'), '"\'=HYPERLINK(""http://x"")"');
  assert.equal(csvCell("+8801700000000"), "'+8801700000000");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell(" padded"), '" padded"');
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(4.5), "4.5");
  assert.equal(csvCell(Number.NaN), "");
  assert.equal(csvCell("ধানমন্ডি হোমস"), "ধানমন্ডি হোমস");
});

test("provider CSV has a BOM, a header row, CRLF lines and percentages", () => {
  const csv = providerRowsToCsv(buildProviderRows(sampleData(), profiles));
  assert.ok(csv.startsWith("\uFEFFProvider ID,Provider,Email,"));
  const lines = csv.slice(1).split("\r\n");
  assert.equal(lines.length, 5, "header + 3 providers + trailing empty line");
  assert.equal(
    lines[1],
    `${P1},Lake Homes,rina@test,VERIFIED,2,1,3,1,1,3500.30,66.67,2,1,1,2,4.5,0`,
  );
  assert.equal(lines[3], `${P3},new@test,new@test,PENDING,0,0,0,0,0,0.00,,0,0,0,0,,0`);
});

// ---------- Routes ----------

const ADMIN_USER = {
  id: "a0000000-0000-4000-8000-000000000001",
  clerkUserId: "clerk-admin",
  isActive: true,
  roles: [{ role: "ADMIN" }],
};
const CUSTOMER_USER = {
  id: "c0000000-0000-4000-8000-000000000001",
  clerkUserId: "clerk-customer",
  isActive: true,
  roles: [{ role: "CUSTOMER" }],
};
const LISTING_TYPES: Record<string, string> = {
  [L1]: "LONG_TERM",
  [L2]: "SHORT_TERM",
  [L3]: "SHORT_TERM",
};

type Where = {
  createdAt?: { gte: Date; lt: Date };
  listing?: { providerId?: string; listingType?: string };
  inquiry?: { listing?: { providerId?: string; listingType?: string } };
  providerId?: string;
  listingType?: string;
  moderationStatus?: string;
};

function fakeDatabase() {
  const data = sampleData();
  // An out-of-range booking that must never be counted by the 7-day report.
  data.bookings.push({
    listingId: L1,
    status: "COMPLETED",
    totalPrice: dec("50000.00"),
    createdAt: at("2026-11-01T05:00:00Z"),
  });
  const calls: Record<string, Where[]> = {};
  const listingMatches = (listingId: string, filter: Where["listing"] = {}) => {
    const listing = data.listings.find((row) => row.id === listingId)!;
    return (
      (!filter.providerId || listing.providerId === filter.providerId) &&
      (!filter.listingType || LISTING_TYPES[listingId] === filter.listingType)
    );
  };
  const dated = (where: Where, date: Date) =>
    !where.createdAt || (date >= where.createdAt.gte && date < where.createdAt.lt);
  const table = <T extends { createdAt: Date }>(
    name: string,
    rows: T[],
    listingOf: (row: T) => string,
    filterOf: (where: Where) => Where["listing"],
  ) => ({
    findMany: async ({ where }: { where: Where }) => {
      (calls[name] ??= []).push(where);
      return rows.filter(
        (row) => dated(where, row.createdAt) && listingMatches(listingOf(row), filterOf(where)),
      );
    },
  });
  const database = {
    user: {
      findUnique: async ({ where }: { where: { clerkUserId: string } }) =>
        [ADMIN_USER, CUSTOMER_USER].find((user) => user.clerkUserId === where.clerkUserId) ?? null,
    },
    providerProfile: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        profiles.find((profile) => profile.id === where.id) ? { id: where.id } : null,
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        profiles.filter((profile) => where.id.in.includes(profile.id)),
    },
    listing: {
      findMany: async ({ where }: { where: Where }) => {
        (calls.listing ??= []).push(where);
        return data.listings.filter((row) =>
          listingMatches(row.id, { providerId: where.providerId, listingType: where.listingType }),
        );
      },
    },
    booking: table(
      "booking",
      data.bookings,
      (row) => row.listingId,
      (where) => where.listing,
    ),
    rentalInquiry: table(
      "rentalInquiry",
      data.inquiries,
      (row) => row.listingId,
      (where) => where.listing,
    ),
    propertyVisit: table(
      "propertyVisit",
      data.visits,
      (row) => row.inquiry.listingId,
      (where) => where.inquiry?.listing,
    ),
    review: table(
      "review",
      data.reviews,
      (row) => row.listingId,
      (where) => where.listing,
    ),
    favorite: table(
      "favorite",
      data.favourites,
      (row) => row.listingId,
      (where) => where.listing,
    ),
  } as unknown as PrismaClient;
  return { database, calls };
}

type RouteResult = { status: number; body: any; text?: string; headers: Record<string, string> };

async function get(
  url: string,
  clerkUserId = "clerk-admin",
  env = fakeDatabase(),
): Promise<RouteResult & { calls: Record<string, Where[]> }> {
  const { createAnalyticsRouter } = await import("./analytics.routes");
  const authenticate: RequestHandler = (_req, res, next) => {
    res.locals.clerkUserId = clerkUserId;
    next();
  };
  const router = createAnalyticsRouter(env.database, authenticate, () => NOW);
  const result = await new Promise<RouteResult>((resolve, reject) => {
    const [path, search = ""] = url.split("?");
    const req = {
      method: "GET",
      url,
      originalUrl: url,
      path,
      baseUrl: "",
      headers: {},
      query: Object.fromEntries(new URLSearchParams(search)),
      params: {},
      app: {},
    } as unknown as Request;
    const headers: Record<string, string> = {};
    let status = 200;
    const res = {
      locals: {} as Record<string, unknown>,
      setHeader(name: string, value: string) {
        headers[name.toLowerCase()] = value;
        return this;
      },
      status(code: number) {
        status = code;
        return this;
      },
      json(body: unknown) {
        resolve({ status, body, headers });
        return this;
      },
      send(text: string) {
        resolve({ status, body: undefined, text, headers });
        return this;
      },
    } as unknown as Response;
    (router as unknown as (rq: Request, rs: Response, next: NextFunction) => void)(req, res, ((
      error?: unknown,
    ) => reject(error ?? new Error("Route not matched"))) as NextFunction);
  });
  return { ...result, calls: env.calls };
}

test("non-admins get 403 and no analytics data is read", async () => {
  const result = await get("/overview", "clerk-customer");
  assert.equal(result.status, 403);
  assert.equal(result.body.error.code, "ADMIN_REQUIRED");
  assert.equal(result.calls.booking, undefined);
});

test("GET /overview applies the date range and returns the full report", async () => {
  const result = await get("/overview?period=7d");
  assert.equal(result.status, 200);
  assert.equal(result.body.success, true);
  assert.deepEqual(result.body.data.range, {
    period: "7d",
    from: "2026-12-14",
    to: "2026-12-20",
    granularity: "day",
    timeZone: "Asia/Dhaka",
  });
  assert.equal(result.body.data.bookings.total, 5, "the November booking is outside the range");
  assert.equal(result.body.data.bookings.grossBookingValue, "3500.30");
  // Only publicly visible reviews are counted.
  assert.deepEqual(
    (({ moderationStatus, isVisible, deletedAt }) => ({ moderationStatus, isVisible, deletedAt }))(
      result.calls.review![0] as Record<string, unknown>,
    ),
    { moderationStatus: "PUBLISHED", isVisible: true, deletedAt: null },
  );
});

test("GET /overview filters by provider and listing type", async () => {
  const result = await get(`/overview?period=7d&providerId=${P1}&listingType=LONG_TERM`);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data.filters, { providerId: P1, listingType: "LONG_TERM" });
  assert.equal(result.body.data.listings.total, 1, "only L1");
  assert.equal(result.body.data.bookings.total, 3);
  assert.equal(result.body.data.reviews.total, 2);
  assert.equal(result.body.data.favourites.total, 0, "the favourite is on P2's listing");
  assert.deepEqual(result.calls.booking![0]!.listing, { providerId: P1, listingType: "LONG_TERM" });
  assert.deepEqual(result.calls.propertyVisit![0]!.inquiry, {
    listing: { providerId: P1, listingType: "LONG_TERM" },
  });
});

test("an unknown provider returns 404 and invalid filters return 400", async () => {
  const missing = await get("/overview?providerId=d1000000-0000-4000-8000-000000000099");
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.code, "PROVIDER_NOT_FOUND");
  const invalid = await get("/overview?period=forever");
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.error.code, "VALIDATION_ERROR");
  assert.equal(invalid.body.error.details[0].field, "period");
});

test("GET /providers is paginated and sorted by gross booking value", async () => {
  const first = await get("/providers?period=7d&limit=1");
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.pagination, { page: 1, limit: 1, total: 2, totalPages: 2 });
  assert.equal(first.body.data[0].providerId, P1);
  assert.equal(first.body.range.from, "2026-12-14");
  const second = await get("/providers?period=7d&limit=1&page=2");
  assert.equal(second.body.data[0].providerId, P2);
});

test("GET /providers with providerId includes that provider even with no listings", async () => {
  const result = await get(`/providers?providerId=${P3}`);
  assert.equal(result.status, 200);
  assert.equal(result.body.pagination.total, 1);
  assert.equal(result.body.data[0].providerId, P3);
  assert.equal(result.body.data[0].listings.total, 0);
});

test("GET /providers.csv downloads the provider table", async () => {
  const result = await get(
    "/providers.csv?period=custom&from=2026-12-14&to=2026-12-20&listingType=SHORT_TERM",
  );
  assert.equal(result.status, 200);
  assert.equal(result.headers["content-type"], "text/csv; charset=utf-8");
  assert.equal(
    result.headers["content-disposition"],
    'attachment; filename="provider-analytics-2026-12-14-to-2026-12-20-short-term.csv"',
  );
  assert.equal(result.headers["cache-control"], "no-store");
  const lines = result.text!.slice(1).trim().split("\r\n");
  assert.equal(
    lines.length,
    3,
    "header + P2 (short-term bookings) + P1 (owns the short-term draft)",
  );
  assert.ok(lines[1]!.startsWith(`${P2},Karim,`));
});

test("GET /providers.csv rejects invalid filters with JSON, not a broken file", async () => {
  const result = await get("/providers.csv?period=custom&from=2026-12-14");
  assert.equal(result.status, 400);
  assert.equal(result.body.error.code, "VALIDATION_ERROR");
});
