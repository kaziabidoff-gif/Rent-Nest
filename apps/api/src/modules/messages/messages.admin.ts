import { prisma } from "../../core/db";
import { recordAudit } from "../admin/admin.audit";
import { personSelect } from "./messages.access";
import { MessageError } from "./messages.errors";
import { shownName } from "./messages.serialize";

export const HIDDEN_PER_DAY = 5;
export const MISCONDUCT_PER_WEEK = 3;
const DAY_MS = 24 * 60 * 60_000;

export async function listReports() {
  const reports = await prisma.conversationReport.findMany({
    where: { status: "OPEN" },
    orderBy: { createdAt: "asc" },
    take: 100,
    include: {
      reporter: { select: personSelect },
      conversation: { select: { id: true, listing: { select: { title: true } } } },
    },
  });
  return reports.map((report) => ({
    id: report.id,
    conversationId: report.conversation.id,
    listingTitle: report.conversation.listing.title,
    reporter: shownName(report.reporter),
    reason: report.reason,
    createdAt: report.createdAt,
  }));
}

/** An admin reads a chat only while it is reported, and each reading is written down. */
export async function readReportedConversation(adminId: string, conversationId: string) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, reports: { some: { status: "OPEN" } } },
    include: {
      listing: { select: { title: true } },
      guest: { select: personSelect },
      host: { select: personSelect },
      messages: { orderBy: { createdAt: "asc" }, take: 500 },
    },
  });
  if (!conversation)
    throw new MessageError(404, "CONVERSATION_NOT_FOUND", "No open report for this chat.");
  // Written before anything is returned: no record, no reading.
  await prisma.$transaction((tx) =>
    recordAudit(tx, {
      adminId,
      action: "CONVERSATION_VIEWED",
      targetType: "CONVERSATION",
      targetId: conversationId,
      summary: `Read a reported chat about ${conversation.listing.title}.`,
    }),
  );
  const guest = shownName(conversation.guest);
  const host = shownName(conversation.host);
  return {
    listingTitle: conversation.listing.title,
    guest,
    host,
    messages: conversation.messages.map((message) => ({
      id: message.id,
      sender:
        message.senderId === conversation.guestId
          ? guest
          : message.senderId === conversation.hostId
            ? host
            : "Rent & Nest",
      text: message.message,
      createdAt: message.createdAt,
    })),
  };
}

export async function closeReport(adminId: string, reportId: string) {
  await prisma.$transaction(async (tx) => {
    const changed = await tx.conversationReport.updateMany({
      where: { id: reportId, status: "OPEN" },
      data: { status: "CLOSED", closedAt: new Date() },
    });
    if (!changed.count) throw new MessageError(404, "REPORT_NOT_FOUND", "Open report not found.");
    await recordAudit(tx, {
      adminId,
      action: "CONVERSATION_REPORT_CLOSED",
      targetType: "CONVERSATION",
      summary: "Closed a chat report.",
    });
  });
}

/**
 * People who repeat: more than 5 hidden details in a day, or 3 or more attempts to get around
 * the app in a week. Only counts and kinds are shown, never what was written.
 */
export async function listRepeatSenders(now = new Date()) {
  const flags = await prisma.safetyFlag.findMany({
    where: { createdAt: { gt: new Date(now.getTime() - 7 * DAY_MS) } },
    select: { userId: true, hidden: true, misconduct: true, createdAt: true },
  });
  const totals = new Map<string, { hiddenToday: number; misconduct: number; kinds: Set<string> }>();
  for (const flag of flags) {
    const total = totals.get(flag.userId) ?? { hiddenToday: 0, misconduct: 0, kinds: new Set() };
    if (flag.hidden.length && now.getTime() - flag.createdAt.getTime() < DAY_MS)
      total.hiddenToday++;
    if (flag.misconduct.length) total.misconduct++;
    for (const kind of flag.misconduct) total.kinds.add(kind);
    totals.set(flag.userId, total);
  }
  const repeats = [...totals].filter(
    ([, total]) => total.hiddenToday > HIDDEN_PER_DAY || total.misconduct >= MISCONDUCT_PER_WEEK,
  );
  const users = await prisma.user.findMany({
    where: { id: { in: repeats.map(([userId]) => userId) } },
    select: personSelect,
  });
  return repeats
    .map(([userId, total]) => {
      const user = users.find((candidate) => candidate.id === userId)!;
      return {
        userId,
        name: shownName(user),
        email: user.email,
        hiddenToday: total.hiddenToday,
        misconductThisWeek: total.misconduct,
        kinds: [...total.kinds],
      };
    })
    .sort((a, b) => b.misconductThisWeek - a.misconductThisWeek || b.hiddenToday - a.hiddenToday);
}
