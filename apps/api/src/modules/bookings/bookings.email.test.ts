import assert from "node:assert/strict";
import test from "node:test";
import { formatBookingEmail, sendBookingEmails, type BookingEmailInfo } from "./bookings.email";

const info: BookingEmailInfo = {
  id: "b1",
  reference: "RN-ABC",
  listingTitle: "Hall <script>",
  startAt: new Date("2026-12-25T04:00:00Z"),
  endAt: new Date("2026-12-25T06:00:00Z"),
  totalPrice: "30000",
  currency: "BDT",
  customerId: "c1",
  providerUserId: "p1",
};
const users = [
  { id: "c1", email: "c@x.com", firstName: "Cara" },
  { id: "p1", email: "p@x.com", firstName: "Pat" },
];

function fakeMailer(fail = false) {
  const sent: { to: string; subject: string }[] = [];
  return {
    sent,
    mailer: {
      configured: () => true,
      async send(email: { to: string; subject: string }) {
        if (fail) throw new Error("refused");
        sent.push(email);
        return { id: "1" };
      },
    },
  };
}

test("a new request emails both the customer and the host", async () => {
  const { sent, mailer } = fakeMailer();
  await sendBookingEmails("requested", info, mailer, async () => users);
  assert.deepEqual(sent.map((m) => m.to).sort(), ["c@x.com", "p@x.com"]);
});

test("acceptance emails both the customer and the host", async () => {
  const { sent, mailer } = fakeMailer();
  await sendBookingEmails("approved", info, mailer, async () => users);
  assert.deepEqual(sent.map((m) => m.to).sort(), ["c@x.com", "p@x.com"]);
});

test("payment emails both the customer and the host", async () => {
  const { sent, mailer } = fakeMailer();
  await sendBookingEmails("paid", info, mailer, async () => users);
  assert.deepEqual(sent.map((m) => m.to).sort(), ["c@x.com", "p@x.com"]);
});

test("a mail failure never throws", async () => {
  const { mailer } = fakeMailer(true);
  await sendBookingEmails("requested", info, mailer, async () => users);
});

test("an unconfigured mailer sends nothing", async () => {
  const { sent } = fakeMailer();
  await sendBookingEmails(
    "requested",
    info,
    {
      configured: () => false,
      send: async () => {
        throw new Error("no");
      },
    },
    async () => users,
  );
  assert.equal(sent.length, 0);
});

test("listing titles are escaped in the html body", () => {
  const mail = formatBookingEmail({ subject: "S", intro: "I" }, info, "Cara");
  assert.ok(!mail.html.includes("<script>"));
});
