import type { Prisma } from "@prisma/client";
import { prisma } from "../../core/db";
import { conversationInclude, sideOf, type Side } from "./messages.access";
import { openConversationIds } from "./messages.open";
import { listingPhoto, shownName, shownText } from "./messages.serialize";

type Filters = { side?: Side; unreadOnly?: boolean; search?: string };

function mine(userId: string, side: Side, unreadOnly?: boolean): Prisma.ConversationWhereInput {
  return {
    [`${side}Id`]: userId,
    ...(unreadOnly ? { [`${side}UnreadSince`]: { not: null } } : {}),
  };
}

/** Matches the other person's name or the listing title. */
function matching(search: string): Prisma.ConversationWhereInput {
  const contains = { contains: search, mode: "insensitive" as const };
  const person = { OR: [{ firstName: contains }, { lastName: contains }] };
  return { OR: [{ listing: { title: contains } }, { guest: person }, { host: person }] };
}

export async function listConversations(userId: string, filters: Filters) {
  const sides: Side[] = filters.side ? [filters.side] : ["guest", "host"];
  const rows = await prisma.conversation.findMany({
    where: {
      AND: [
        { OR: sides.map((side) => mine(userId, side, filters.unreadOnly)) },
        filters.search ? matching(filters.search) : {},
      ],
    },
    include: { ...conversationInclude, messages: { orderBy: { createdAt: "desc" }, take: 1 } },
    orderBy: { lastMessageAt: "desc" },
    take: 100,
  });
  const open = await openConversationIds(rows);
  return Promise.all(
    rows.map(async (row) => {
      const side = sideOf(row, userId);
      const last = row.messages[0];
      return {
        id: row.id,
        side,
        name: shownName(side === "guest" ? row.host : row.guest),
        listing: {
          id: row.listing.id,
          title: row.listing.title,
          photoUrl: await listingPhoto(row.listing),
        },
        lastMessage: last
          ? {
              text: shownText(last, open.has(row.id)),
              type: last.type,
              mine: last.senderId === userId,
            }
          : null,
        lastMessageAt: row.lastMessageAt,
        unread: row[`${side}UnreadSince`] !== null,
      };
    }),
  );
}

export async function unreadCounts(userId: string) {
  const [guest, host] = await Promise.all(
    (["guest", "host"] as const).map((side) =>
      prisma.conversation.count({ where: mine(userId, side, true) }),
    ),
  );
  return { guest, host, total: guest! + host! };
}
