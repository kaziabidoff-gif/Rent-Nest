/**
 * Two people chatting against a real PostgreSQL database: a renter with an owner, a guest with a host,
 * a stranger who is refused and a blocked person.
 * Usage: DATABASE_URL=postgresql://…@localhost:5432/scratch pnpm exec tsx scripts/verify-messages.mts
 * It writes rows and leaves them there, so it refuses any database that is not on this machine.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const host = new URL(process.env.DATABASE_URL ?? "postgresql://missing").hostname;
if (!["localhost", "127.0.0.1"].includes(host))
  throw new Error("Use a throwaway database on localhost.");

const { prisma } = await import("../src/core/db");
const messages = "../src/modules/messages/messages";
const { sendMessage, startConversation } = await import(`${messages}.send`);
const { getConversation, listMessages, markRead } = await import(`${messages}.conversation`);
const { listConversations, unreadCounts } = await import(`${messages}.inbox`);
const { requestShare, answerShare } = await import(`${messages}.contacts`);
const { blockOtherPerson, reportConversation } = await import(`${messages}.safety`);
const { postBookingMessages } = await import(`${messages}.automatic`);
const { sendUnreadEmails } = await import(`${messages}.emails`);
const { messageSessionGuests } = await import(`${messages}.broadcast`);
const admin = await import(`${messages}.admin`);
const inquiries = await import("../src/modules/inquiries/inquiries.service");
type BookingUser = import("../src/modules/auth/auth.require-user").BookingUser;

const run = randomUUID().slice(0, 8);
let passed = 0;
async function check(name: string, body: () => Promise<void>) {
  await body();
  passed += 1;
  console.log(`ok - ${name}`);
}
const refuses = (work: Promise<unknown>, code: string) => assert.rejects(work, { code });

const person = (name: string) =>
  prisma.user.create({
    data: {
      clerkUserId: `verify_${name}_${run}`,
      email: `${name}-${run}@example.test`,
      firstName: name,
    },
  });
const [ownerRow, renterRow, guestRow, strangerRow, adminRow] = [
  await person("Owner"),
  await person("Renter"),
  await person("Guest"),
  await person("Stranger"),
  await person("Admin"),
];
const profile = await prisma.providerProfile.create({
  data: { userId: ownerRow.id, verificationStatus: "VERIFIED" },
});
const owner: BookingUser = {
  id: ownerRow.id,
  roles: ["PROVIDER", "CUSTOMER"],
  providerProfile: profile,
};
const customer = (id: string): BookingUser => ({ id, roles: ["CUSTOMER"], providerProfile: null });
const renter = customer(renterRow.id);
const guest = customer(guestRow.id);
const stranger = customer(strangerRow.id);

const listing = (title: string, listingType: "LONG_TERM" | "EXPERIENCE") =>
  prisma.listing.create({
    data: {
      providerId: profile.id,
      title: `${title} ${run}`,
      description: "Made by verify-messages.",
      listingType,
      propertyType: listingType === "LONG_TERM" ? "APARTMENT" : "VENUE",
      status: "PUBLISHED",
      address: "Test road",
      city: "Dhaka",
      price: "18000",
      ...(listingType === "LONG_TERM"
        ? {
            longTermDetails: {
              create: { bedrooms: 2, bathrooms: 1, availableFrom: new Date("2027-01-01") },
            },
          }
        : {}),
    },
  });
const flat = await listing("Flat", "LONG_TERM");
const walk = await listing("Old Town walk", "EXPERIENCE");
const say = (text: string) => ({ text, clientKey: randomUUID() });

let flatChat = "";
await check("a renter asks an owner, and an inquiry is opened for visits", async () => {
  const started = await startConversation(renter, flat.id, say("Is it still free?"));
  flatChat = started.conversationId;
  assert.equal(await prisma.rentalInquiry.count({ where: { listingId: flat.id } }), 1);
  const detail = await getConversation(renter, flatChat);
  assert.equal(detail.nextStep?.kind, "REQUEST_VISIT");
  assert.equal((await unreadCounts(owner.id)).host, 1);
});

await check("a stranger cannot read or write it", async () => {
  await refuses(getConversation(stranger, flatChat), "CONVERSATION_NOT_FOUND");
  await refuses(listMessages(stranger, flatChat), "CONVERSATION_NOT_FOUND");
  await refuses(sendMessage(stranger, flatChat, say("hello")), "CONVERSATION_NOT_FOUND");
  await refuses(reportConversation(stranger, flatChat, "not mine"), "CONVERSATION_NOT_FOUND");
  assert.deepEqual(await listConversations(stranger.id, {}), []);
});

await check("a number is hidden before it is saved, and the sender is told", async () => {
  const sent = await sendMessage(owner, flatChat, say("Call 01712345678 about the advance"));
  assert.deepEqual(sent.hidden, ["PHONE"]);
  const saved = await prisma.message.findUniqueOrThrow({ where: { id: sent.message.id } });
  assert.equal(saved.message, "Call [hidden] about the advance");
  assert.equal(await prisma.safetyFlag.count({ where: { userId: owner.id } }), 1);
});

await check("the renter is warned about money, and reading is seen", async () => {
  const before = await listMessages(renter, flatChat);
  assert.equal(before.messages.at(-1)!.moneyWarning, true);
  await markRead(renter, flatChat);
  assert.equal((await unreadCounts(renter.id)).total, 0);
  assert.ok((await listMessages(owner, flatChat)).otherReadAt);
});

await check("a double tap sends once", async () => {
  const message = say("See you on Friday");
  const [first, second] = await Promise.all([
    sendMessage(renter, flatChat, message),
    sendMessage(renter, flatChat, message),
  ]);
  assert.equal(first.message.id, second.message.id);
});

await check("the old inquiry addresses still show and add to the same chat", async () => {
  const [inquiry] = await inquiries.listInquiries(renter);
  assert.equal(inquiry!.messages.length, 3);
  await inquiries.sendInquiryMessage(owner, inquiry!.id, "Yes, it is free. 01712345678");
  const chat = await listMessages(renter, flatChat);
  assert.equal(chat.messages.at(-1)!.text, "Yes, it is free. [hidden]");
});

await check("numbers open only when both agree", async () => {
  await requestShare(owner, flatChat, "01711 000000");
  await refuses(answerShare(owner, flatChat, true, "01711000000"), "NO_SHARE_REQUEST");
  assert.equal((await getConversation(renter, flatChat)).contacts.card, null);
  await answerShare(renter, flatChat, true, "01822000000");
  assert.equal((await getConversation(renter, flatChat)).contacts.card?.phone, "01711000000");
  assert.equal((await getConversation(owner, flatChat)).contacts.card?.phone, "01822000000");
  const sent = await sendMessage(renter, flatChat, say("My other number is 01933000000"));
  assert.deepEqual(sent.hidden, []);
});

await check("a blocked person cannot write either way, and history stays", async () => {
  await blockOtherPerson(renter, flatChat, true);
  await refuses(sendMessage(owner, flatChat, say("hello")), "CANNOT_SEND");
  await refuses(sendMessage(renter, flatChat, say("hello")), "CANNOT_SEND");
  assert.ok((await listMessages(owner, flatChat)).messages.length > 3);
  assert.equal((await getConversation(owner, flatChat)).blockedByMe, false);
  await blockOtherPerson(renter, flatChat, false);
});

await check("an admin reads a chat only while it is reported, and it is logged", async () => {
  await refuses(admin.readReportedConversation(adminRow.id, flatChat), "CONVERSATION_NOT_FOUND");
  await reportConversation(renter, flatChat, "Asking for money first");
  const [report] = (await admin.listReports()).filter((r) => r.conversationId === flatChat);
  await admin.readReportedConversation(adminRow.id, flatChat);
  assert.equal(await prisma.adminAuditLog.count({ where: { targetId: flatChat } }), 1);
  await admin.closeReport(adminRow.id, report!.id);
  await refuses(admin.readReportedConversation(adminRow.id, flatChat), "CONVERSATION_NOT_FOUND");
});

const inTenHours = new Date(Date.now() + 10 * 3_600_000);
const session = await prisma.experienceSession.create({
  data: {
    listingId: walk.id,
    startAt: inTenHours,
    endAt: new Date(inTenHours.getTime() + 3_600_000),
    capacity: 8,
  },
});
const book = (customerId: string, status: "AWAITING_PAYMENT" | "CONFIRMED") =>
  prisma.booking.create({
    data: {
      bookingReference: `V-${randomUUID().slice(0, 12)}`,
      listingId: walk.id,
      sessionId: session.id,
      customerId,
      startAt: session.startAt,
      endAt: session.endAt,
      guestCount: 2,
      totalPrice: "1000",
      status,
    },
  });
const booking = await book(guest.id, "AWAITING_PAYMENT");

let walkChat = "";
await check("before payment a guest's details are hidden, even split into pieces", async () => {
  walkChat = (await startConversation(guest, walk.id, say("017"))).conversationId;
  await sendMessage(guest, walkChat, say("12"));
  const last = await sendMessage(guest, walkChat, say("345678"));
  assert.equal(last.message.text, "[hidden]");
  assert.equal((await getConversation(guest, walkChat)).nextStep?.kind, "PAY");
});

await check("payment opens contacts and posts two automatic messages once", async () => {
  await prisma.booking.update({ where: { id: booking.id }, data: { status: "CONFIRMED" } });
  await postBookingMessages();
  await postBookingMessages();
  const chat = await listMessages(guest, walkChat);
  const events = chat.messages.filter((m) => m.from === "system").map((m) => m.event);
  assert.deepEqual(events.sort(), ["confirmed", "dayBefore"]);
  const detail = await getConversation(guest, walkChat);
  assert.equal(detail.contacts.card?.email, ownerRow.email);
  assert.equal(detail.nextStep?.kind, "SEE_TICKET");
});

await check("cancelling closes contacts again and says so", async () => {
  await prisma.booking.update({ where: { id: booking.id }, data: { status: "CANCELLED" } });
  await prisma.bookingCancellation.create({
    data: { bookingId: booking.id, requestedBy: guest.id, status: "COMPLETED" },
  });
  await postBookingMessages();
  const chat = await listMessages(guest, walkChat);
  assert.equal(chat.messages.at(-1)!.event, "cancelled");
  assert.equal((await getConversation(guest, walkChat)).contacts.card, null);
});

await check("a host writes once to all confirmed guests, each in their own chat", async () => {
  await book(guest.id, "CONFIRMED");
  await book(stranger.id, "CONFIRMED");
  const key = randomUUID();
  const first = await messageSessionGuests(owner, session.id, "Meet at the gate", key);
  const second = await messageSessionGuests(owner, session.id, "Meet at the gate", key);
  assert.deepEqual([first.sent, second.sent], [2, 0]);
  const theirs = await listConversations(stranger.id, {});
  assert.equal(theirs.length, 1);
  await refuses(getConversation(stranger, walkChat), "CONVERSATION_NOT_FOUND");
  await refuses(messageSessionGuests(renter, session.id, "x", key), "SESSION_NOT_FOUND");
});

await check("one email after ten minutes, without the message", async () => {
  const sent: { to: string; text: string }[] = [];
  const mailer = {
    configured: () => true,
    send: async (email: { to: string; text: string }) => {
      sent.push(email);
      return { id: "test" };
    },
  };
  const later = new Date(Date.now() + 11 * 60_000);
  await sendUnreadEmails(mailer, later);
  await sendUnreadEmails(mailer, later);
  const mine = sent.filter((email) => email.to === guestRow.email);
  assert.equal(mine.length, 1);
  assert.ok(!mine[0]!.text.includes("Meet at the gate"));
});

const pushy = customer((await person("Pushy")).id);
let pushyChat = "";
await check("repeat senders are listed for admins with counts only", async () => {
  pushyChat = (await startConversation(pushy, flat.id, say("Call me"))).conversationId;
  await sendMessage(pushy, pushyChat, say("Text me on WhatsApp"));
  await sendMessage(pushy, pushyChat, say("Send the advance to my bKash"));
  const flagged = (await admin.listRepeatSenders()).find((s) => s.userId === pushy.id);
  assert.equal(flagged?.misconductThisWeek, 3);
});

await check("30 messages in 5 minutes is the limit", async () => {
  for (let sent = 3; sent < 30; sent++) await sendMessage(pushy, pushyChat, say(`note ${sent}`));
  await refuses(sendMessage(pushy, pushyChat, say("one more")), "MESSAGE_LIMIT");
});

await check("ten new chats a day is the limit", async () => {
  const talker = customer((await person("Talker")).id);
  for (let index = 0; index < 10; index++) {
    const next = await listing(`Home ${index}`, "LONG_TERM");
    await startConversation(talker, next.id, say("Is it still free?"));
  }
  const eleventh = await listing("Home 11", "LONG_TERM");
  await refuses(startConversation(talker, eleventh.id, say("Hello")), "CONVERSATION_LIMIT");
});

console.log(`\n${passed} checks passed.`);
await prisma.$disconnect();
