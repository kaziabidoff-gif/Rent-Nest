import type { PrismaClient } from "@prisma/client";
import { looksLikeSearch } from "./chatbot.criteria";
import { callGemini, requireGeminiKey } from "./chatbot.gemini";
import { createListingLookup, type ListingSearchResult } from "./chatbot.listings";
import { buildListingBlock } from "./chatbot.prompt";
import { MAX_TURN_LENGTH, parseChatRequest, type ChatRequest } from "./chatbot.validation";

type Deps = {
  db: Pick<PrismaClient, "listing">;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
};
export type ChatReply = { reply: string };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** Non-listing pages the assistant may link to (the ones named in the system prompt). */
const ALLOWED_PAGES = new Set(["/listings", "/dashboard/bookings", "/dashboard/agreements"]);

/** Listing IDs a reply links to or mentions, lower-cased and de-duplicated. */
export function linkedListingIds(reply: string): string[] {
  return [
    ...new Set(
      [...reply.matchAll(new RegExp(`/listings/(${UUID})`, "gi"))].map((match) =>
        match[1].toLowerCase(),
      ),
    ),
  ];
}

/**
 * The model's output is untrusted: a link survives only when it points to a verified listing or an allowed page.
 * Any other link is reduced to its label, so an invented listing can never be clicked.
 */
export function sanitizeReply(reply: string, validIds: ReadonlySet<string>): string {
  const bareListing = new RegExp(
    `(?<!\\]\\()(?<![\\w/.:-])(?:https?://[^\\s/()]+)?/listings/(${UUID})`,
    "gi",
  );
  const listingPath = new RegExp(`/listings/(${UUID})(?:[/?#]\\S*)?$`, "i");
  return reply
    .replace(bareListing, (_whole, id: string) =>
      validIds.has(id.toLowerCase()) ? `/listings/${id.toLowerCase()}` : "(listing not available)",
    )
    .replace(/\[([^\]\n]+)\]\(([^()\s]*)\)/g, (_whole, label: string, target: string) => {
      const id = listingPath.exec(target)?.[1].toLowerCase();
      if (id) return validIds.has(id) ? `[${label}](/listings/${id})` : label;
      return ALLOWED_PAGES.has(target) ? `[${label}](${target})` : label;
    })
    .trim();
}

/** Keeps replies within the history limit, cutting at a line break so no link is split. */
export function capReply(reply: string, max = MAX_TURN_LENGTH): string {
  if (reply.length <= max) return reply;
  const cut = reply.slice(0, max);
  const lineEnd = cut.lastIndexOf("\n");
  return (lineEnd > 0 ? cut.slice(0, lineEnd) : cut).trim();
}

export function createChatbotService({ db, env = process.env, fetchImpl }: Deps) {
  const lookup = createListingLookup(db);
  const logLookupError = (error: unknown) =>
    console.error(
      "[ai-chatbot] Listing lookup failed:",
      error instanceof Error ? error.name : "unknown",
    );

  async function findListings(request: ChatRequest) {
    // A follow-up such as "what about in Mirpur?" only makes sense with the search before it.
    const wantsListings =
      looksLikeSearch(request.message) ||
      request.history.some((turn) => turn.role === "user" && looksLikeSearch(turn.content));
    if (!wantsListings) return undefined;
    // General questions should still be answered when the database is unavailable.
    return lookup.search(request.message, request.history).catch((error) => {
      logLookupError(error);
      return null;
    });
  }

  /** The listings a reply may link to. Ones from earlier turns are re-checked because history comes from the browser. */
  async function verifiedIds(reply: string, found: ListingSearchResult | null | undefined) {
    const validIds = new Set(found?.listings.map((listing) => listing.id.toLowerCase()));
    const unchecked = linkedListingIds(reply).filter((id) => !validIds.has(id));
    if (!unchecked.length) return validIds;
    const published = await lookup.publishedIds(unchecked).catch((error) => {
      logLookupError(error);
      return [] as string[];
    });
    for (const id of published) validIds.add(id.toLowerCase());
    return validIds;
  }

  async function chat(body: unknown): Promise<ChatReply> {
    const request = parseChatRequest(body);
    requireGeminiKey(env);

    const found = await findListings(request);
    const reply = capReply(await callGemini(request, buildListingBlock(found), env, fetchImpl));
    const validIds = await verifiedIds(reply, found);
    return { reply: capReply(sanitizeReply(reply, validIds)) };
  }

  return { chat };
}
