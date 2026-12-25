import "dotenv/config";
import app from "./app";
import { prisma } from "./core/db";
import { postBookingMessages } from "./modules/messages/messages.automatic";
import { sendUnreadEmails } from "./modules/messages/messages.emails";
import { runBookingLifecycle } from "./modules/bookings/bookings.routes";
import { assertGatewayAddress } from "./modules/payments/payments.gateway";
import { recheckOpenCheckouts } from "./modules/payments/payments.service";
import { runAvailabilityChecks } from "./modules/long-term/long-term.upkeep";

const PORT = Number(process.env.PORT) || 4000;
// Refuses to start pointed at real money by mistake.
assertGatewayAddress();

const bookingLifecycle = setInterval(() => {
  void runBookingLifecycle().catch((error) =>
    console.error("Booking lifecycle update failed", error),
  );
  void recheckOpenCheckouts().catch((error) => console.error("Payment check failed", error));
  void postBookingMessages().catch((error) => console.error("Booking messages failed", error));
  void sendUnreadEmails().catch((error) => console.error("Unread message emails failed", error));
  void runAvailabilityChecks().catch((error) => console.error("Availability checks failed", error));
}, 60_000);
bookingLifecycle.unref();
void runBookingLifecycle().catch((error) =>
  console.error("Booking lifecycle update failed", error),
);

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`Rent & Nest API running on port ${PORT}`);
});

async function shutdown(signal: string) {
  console.log(`${signal} received. Shutting down...`);

  server.close(async () => {
    clearInterval(bookingLifecycle);
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
