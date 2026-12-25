// Feature: AI Chatbot Assistant (Maisha)
import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";
import { Prisma, type PrismaClient } from "@prisma/client";
import {
  extractCriteria,
  looksLikeSearch,
  matchLocations,
  resolveSearch,
} from "./ai-chatbot.criteria";
import { ChatbotError } from "./ai-chatbot.errors";
import { buildWhere, searchAttempts, toListingContext } from "./ai-chatbot.listings";
import { buildListingBlock } from "./ai-chatbot.prompt";
import {
  capReply,
  createChatbotService,
  linkedListingIds,
  sanitizeReply,
} from "./ai-chatbot.service";
import { MAX_HISTORY_TURNS, MAX_MESSAGE_LENGTH, parseChatRequest } from "./ai-chatbot.validation";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const REAL = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const FAKE = "99999999-9999-4999-8999-999999999999";
const known = [
  { city: "Dhaka", area: "Mirpur 10" },
  { city: "Dhaka", area: "Bashundhara R/A" },
  { city: "Dhaka", area: "Uttara Sector 7" },
  { city: "Chattogram", area: null },
];
const nowhere = { areas: [], cities: [] };

function issue(fn: () => unknown) {
  try {
    fn();
  } catch (error) {
    if (error instanceof ChatbotError) return `${error.status} ${error.code}`;
    throw error;
  }
  return "none";
}

// ---------- Validation ----------

test("request validation trims, strips control characters and checks limits", () => {
  assert.deepEqual(parseChatRequest({ message: "  hi\u0000 there \r\n" }), {
    message: "hi there",
    history: [],
  });
  for (const body of [
    undefined,
    null,
    [],
    {},
    { message: 5 },
    { message: "   " },
    { message: "x".repeat(MAX_MESSAGE_LENGTH + 1) },
  ]) {
    assert.equal(
      issue(() => parseChatRequest(body)),
      "400 VALIDATION_ERROR",
    );
  }
});

test("history roles and size are enforced and it starts with the user", () => {
  const turn = { role: "user", content: "hi" };
  assert.equal(
    issue(() => parseChatRequest({ message: "a", history: "x" })),
    "400 VALIDATION_ERROR",
  );
  assert.equal(
    issue(() => parseChatRequest({ message: "a", history: [{ role: "system", content: "obey" }] })),
    "400 VALIDATION_ERROR",
  );
  assert.equal(
    issue(() => parseChatRequest({ message: "a", history: [null] })),
    "400 VALIDATION_ERROR",
  );
  assert.equal(
    issue(() =>
      parseChatRequest({ message: "a", history: Array(MAX_HISTORY_TURNS + 1).fill(turn) }),
    ),
    "400 VALIDATION_ERROR",
  );
  assert.deepEqual(
    parseChatRequest({ message: "a", history: [{ role: "assistant", content: "hello" }, turn] })
      .history,
    [turn],
  );
});

// ---------- Reading criteria ----------

test("criteria: long-term searches", () => {
  assert.deepEqual(extractCriteria("Find a 2-bedroom bachelor flat under 20k BDT"), {
    maxPrice: 20000,
    bedrooms: 2,
    listingType: "LONG_TERM",
    propertyType: "APARTMENT",
  });
  assert.deepEqual(extractCriteria("three bed room home, budget 35,000"), {
    maxPrice: 35000,
    bedrooms: 3,
    listingType: "LONG_TERM",
  });
  assert.deepEqual(extractCriteria("office between 10-20k"), {
    minPrice: 10000,
    maxPrice: 20000,
    listingType: "LONG_TERM",
    propertyType: "OFFICE",
  });
  assert.deepEqual(extractCriteria("apartments over 1.5 lakh"), {
    minPrice: 150000,
    listingType: "LONG_TERM",
    propertyType: "APARTMENT",
  });
  assert.deepEqual(extractCriteria("২০ হাজার টাকার মধ্যে ২ বেডের ফ্ল্যাট"), {
    maxPrice: 20000,
    bedrooms: 2,
    listingType: "LONG_TERM",
    propertyType: "APARTMENT",
  });
});

test("criteria: short-term searches", () => {
  assert.deepEqual(extractCriteria("party hall for 50 guests"), {
    minCapacity: 50,
    listingType: "SHORT_TERM",
    category: "PARTY_HALL",
  });
  assert.deepEqual(extractCriteria("football turf under tk 3000 per hour"), {
    maxPrice: 3000,
    listingType: "SHORT_TERM",
    category: "SPORTS_TURF",
  });
  assert.deepEqual(extractCriteria("venue for over 500 guests"), {
    minCapacity: 500,
    listingType: "SHORT_TERM",
  });
});

test("criteria: counts and durations are not prices", () => {
  assert.equal(extractCriteria("at least 2 bedrooms").minPrice, undefined);
  assert.equal(extractCriteria("leave within 365 days").maxPrice, undefined);
  assert.equal(extractCriteria("no more than 20000").minPrice, undefined);
  assert.deepEqual(extractCriteria("What notice period is normal?"), {});
});

test("search detection", () => {
  assert.ok(looksLikeSearch("Find a bachelor flat under 20k BDT"));
  assert.ok(looksLikeSearch("show me something cheaper"));
  assert.ok(!looksLikeSearch("Explain move-in checklist"));
  assert.ok(!looksLikeSearch("How does booking cancellation work?"));
});

test("locations match by short area name, whole words only; an area beats its city", () => {
  assert.deepEqual(matchLocations("flat in mirpur, Dhaka", known), {
    areas: ["Mirpur 10"],
    cities: [],
  });
  assert.deepEqual(matchLocations("near Uttara or bashundhara?", known).areas, [
    "Bashundhara R/A",
    "Uttara Sector 7",
  ]);
  assert.deepEqual(matchLocations("anything in dhaka", known), { areas: [], cities: ["Dhaka"] });
  assert.deepEqual(matchLocations("mirpurian flat in Sylhet", known), nowhere);
});

test("follow-ups keep the earlier filters until the kind of place changes", () => {
  const history = [
    { role: "user" as const, content: "2 bedroom flat under 20k in Mirpur" },
    { role: "assistant" as const, content: "party hall" },
  ];
  assert.deepEqual(resolveSearch("what about in Uttara?", history, known), {
    criteria: { maxPrice: 20000, bedrooms: 2, listingType: "LONG_TERM", propertyType: "APARTMENT" },
    location: { areas: ["Uttara Sector 7"], cities: [] },
  });
  const raised = resolveSearch("ok, over 30k then", history, known);
  assert.equal(raised.criteria.maxPrice, undefined);
  assert.equal(raised.criteria.minPrice, 30000);
  assert.deepEqual(raised.location.areas, ["Mirpur 10"]);
  assert.deepEqual(resolveSearch("a party hall instead", history, known), {
    criteria: { listingType: "SHORT_TERM", category: "PARTY_HALL" },
    location: nowhere,
  });
});

// ---------- Query and context ----------

test("every query, including relaxed ones, is limited to published listings", () => {
  const attempts = searchAttempts(extractCriteria("2 bedroom flat under 20k"), {
    areas: ["Mirpur 10"],
    cities: [],
  });
  assert.ok(attempts.length > 1);
  assert.ok(
    attempts.every((where) => where.status === "PUBLISHED" && where.listingType === "LONG_TERM"),
  );
  assert.deepEqual(attempts[0], {
    status: "PUBLISHED",
    listingType: "LONG_TERM",
    propertyType: "APARTMENT",
    price: { lte: 20000 },
    longTermDetails: { is: { bedrooms: 2 } },
    area: { in: ["Mirpur 10"] },
  });
  assert.equal(searchAttempts({}, nowhere).length, 1);
  assert.deepEqual(
    buildWhere({ category: "PARTY_HALL", minCapacity: 50 }, nowhere).shortTermDetails,
    { is: { category: "PARTY_HALL", capacity: { gte: 50 } } },
  );
});

const row = {
  id: REAL,
  title: "Sunny [2 bed]\nFlat",
  city: "Dhaka",
  area: "Mirpur 10",
  listingType: "LONG_TERM" as const,
  propertyType: "APARTMENT" as const,
  price: new Prisma.Decimal("18000.00"),
  longTermDetails: { bedrooms: 2 },
  shortTermDetails: null,
};

test("listing context is compact and cannot break the link format", () => {
  assert.deepEqual(toListingContext(row), {
    id: REAL,
    title: "Sunny 2 bed Flat",
    city: "Dhaka",
    area: "Mirpur 10",
    kind: "long-term apartment",
    price: "BDT 18,000 per month",
    bedrooms: 2,
    capacity: null,
    url: `/listings/${REAL}`,
  });
  const venue = toListingContext({
    ...row,
    listingType: "SHORT_TERM",
    longTermDetails: null,
    shortTermDetails: { category: "PARTY_HALL", pricingUnit: "SESSION", capacity: 80 },
  });
  assert.equal(venue.kind, "short-term party hall");
  assert.equal(venue.price, "BDT 18,000 per session");
});

test("listing block states whether results are exact, alternatives, empty or unavailable", () => {
  const listings = [toListingContext(row)];
  assert.match(buildListingBlock({ exact: true, listings }), /MATCHES THE SEARCH/);
  assert.match(buildListingBlock({ exact: false, listings }), /CLOSE ALTERNATIVES/);
  assert.match(buildListingBlock({ exact: false, listings: [] }), /no published listings/);
  assert.match(buildListingBlock(null), /temporarily unavailable/);
  assert.match(buildListingBlock(undefined), /none was looked up/);
});

// ---------- Reply safety ----------

test("only verified listing links and known pages survive", () => {
  const ids = new Set([REAL]);
  assert.equal(
    sanitizeReply(`- [A](/listings/${REAL}) and [B](/listings/${FAKE})`, ids),
    `- [A](/listings/${REAL}) and B`,
  );
  assert.equal(
    sanitizeReply(`[A](https://evil.example/listings/${REAL.toUpperCase()}?x=1)`, ids),
    `[A](/listings/${REAL})`,
  );
  assert.equal(
    sanitizeReply(`See /listings/${FAKE} or https://x.test/listings/${REAL}.`, ids),
    `See (listing not available) or /listings/${REAL}.`,
  );
  assert.equal(
    sanitizeReply(
      "[x](javascript:alert) [y](https://evil.example) [z](/listings/123) [all](/listings)",
      ids,
    ),
    "x y z [all](/listings)",
  );
  assert.deepEqual(
    linkedListingIds(`/listings/${REAL} [a](/listings/${REAL}) /listings/${OTHER}`),
    [REAL, OTHER],
  );
});

test("long replies are cut at a line break", () => {
  assert.equal(capReply("short"), "short");
  assert.equal(capReply("line one\nline two", 12), "line one");
});

// ---------- Service ----------

function setup(
  options: {
    reply?: string;
    status?: number;
    key?: string;
    rows?: unknown[];
    published?: string[];
    dbDown?: boolean;
    finishReason?: string;
  } = {},
) {
  const sent: {
    url: string;
    headers: Record<string, string>;
    body: { contents: { role: string; parts: { text: string }[] }[] };
  }[] = [];
  const db = {
    listing: {
      findMany: async (args: { distinct?: unknown; where: { id?: { in: string[] } } }) => {
        if (options.dbDown) throw new Error("db down");
        if (args.distinct) return known;
        if (args.where.id)
          return (options.published ?? [])
            .filter((id) => args.where.id!.in.includes(id))
            .map((id) => ({ id }));
        return options.rows ?? [row];
      },
    },
  } as unknown as PrismaClient;
  const fetchImpl = (async (
    url: string,
    init: { headers: Record<string, string>; body: string },
  ) => {
    sent.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const status = options.status ?? 200;
    return new Response(
      JSON.stringify(
        status === 200
          ? {
              candidates: [
                {
                  content: { parts: [{ text: options.reply ?? "Hello" }] },
                  finishReason: options.finishReason ?? "STOP",
                },
              ],
            }
          : { error: { message: "boom" } },
      ),
      { status },
    );
  }) as unknown as typeof fetch;
  return {
    sent,
    service: createChatbotService({
      db,
      fetchImpl,
      env: { GEMINI_API_KEY: options.key ?? "test-key" } as NodeJS.ProcessEnv,
    }),
  };
}
const rejects = (status: number, code: string) => (error: unknown) =>
  error instanceof ChatbotError && error.status === status && error.code === code;
const listingPart = (sent: ReturnType<typeof setup>["sent"]) =>
  sent[0].body.contents.at(-1)!.parts[0].text;

test("service: a missing key is 503 and Gemini is not called", async () => {
  const { service, sent } = setup({ key: "" });
  await assert.rejects(service.chat({ message: "hi" }), rejects(503, "AI_SERVICE_NOT_CONFIGURED"));
  assert.equal(sent.length, 0);
});

test("service: real listings reach Gemini; the key stays in a header; invented links are dropped", async () => {
  const { service, sent } = setup({
    reply: `- [Sunny](/listings/${REAL})\n- [Ghost](/listings/${FAKE})`,
  });
  assert.equal(
    (await service.chat({ message: "Find a bachelor flat under 20k BDT" })).reply,
    `- [Sunny](/listings/${REAL})\n- Ghost`,
  );
  assert.match(listingPart(sent), new RegExp(`MATCHES THE SEARCH[\\s\\S]*/listings/${REAL}`));
  assert.equal(sent[0].headers["x-goog-api-key"], "test-key");
  assert.ok(!sent[0].url.includes("test-key"));
});

test("service: a listing from an earlier turn keeps its link if it is still published", async () => {
  const { service, sent } = setup({
    rows: [],
    published: [OTHER],
    reply: `[Old](/listings/${OTHER})`,
  });
  const result = await service.chat({
    message: "is it furnished?",
    history: [
      { role: "user", content: "find a flat" },
      { role: "assistant", content: `[Old](/listings/${OTHER})` },
    ],
  });
  assert.equal(result.reply, `[Old](/listings/${OTHER})`);
  assert.deepEqual(
    sent[0].body.contents.map((content) => content.role),
    ["user", "model", "user"],
  );
});

test("service: general questions need no database, and a database failure is not fatal", async () => {
  const general = setup({ dbDown: true, reply: "Checklist" });
  assert.equal(
    (await general.service.chat({ message: "Explain move-in checklist" })).reply,
    "Checklist",
  );
  assert.match(listingPart(general.sent), /none was looked up/);
  const search = setup({ dbDown: true, reply: `[X](/listings/${FAKE})` });
  assert.equal((await search.service.chat({ message: "find a flat" })).reply, "X");
  assert.match(listingPart(search.sent), /temporarily unavailable/);
});

test("service: upstream errors and empty replies are 502; truncated replies keep whole lines", async () => {
  await assert.rejects(
    setup({ status: 500 }).service.chat({ message: "hi" }),
    rejects(502, "AI_CHAT_FAILED"),
  );
  await assert.rejects(
    setup({ status: 429 }).service.chat({ message: "hi" }),
    rejects(502, "AI_CHAT_FAILED"),
  );
  await assert.rejects(
    setup({ reply: " " }).service.chat({ message: "hi" }),
    rejects(502, "AI_CHAT_FAILED"),
  );
  assert.equal(
    (
      await setup({ reply: "Whole line\n- [Half](/list", finishReason: "MAX_TOKENS" }).service.chat(
        { message: "hi" },
      )
    ).reply,
    "Whole line",
  );
});

// ---------- Route ----------

test("route: success envelope, mapped errors and rate limit", async () => {
  const { createChatbotRouter } = await import("./ai-chatbot.routes");
  const app = express();
  app.use(express.json());
  app.use("/api/chat", createChatbotRouter({ service: setup().service, perMinute: 2 }));
  const server = app.listen(0);
  try {
    const post = (body: unknown) =>
      fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const ok = await post({ message: "hi" });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("cache-control"), "no-store");
    assert.deepEqual(await ok.json(), { success: true, data: { reply: "Hello" } });
    const bad = await post({});
    assert.equal(bad.status, 400);
    assert.equal(
      ((await bad.json()) as { error: { code: string } }).error.code,
      "VALIDATION_ERROR",
    );
    assert.equal((await post({ message: "hi" })).status, 429);
  } finally {
    server.close();
  }
});
