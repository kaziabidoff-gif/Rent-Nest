import {
  BookingStatus,
  CancellationStatus,
  NotificationType,
  Prisma,
  UserRole,
} from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "../../core/db";
import { MAX_ADVANCE_DAYS } from "../availability/availability.engine-config";
import { hasAnyHours, weeklyWindows } from "../availability/availability.rules";
import { latestBookableStart, validateSlotSpan } from "../availability/availability.slots";
import type { BookingUser } from "../auth/auth.require-user";
import {
  bookingInclude,
  BookingError,
  serialize,
  type BookingResult,
} from "../bookings/bookings.service";
import { refundBooking } from "../payments/payments.refunds";
import { quote, QuoteError, serializeQuoteLine } from "../pricing/pricing.quote";
import {
  expireSessionHolds,
  HOLD_MINUTES,
  lockSession,
  returnSeats,
  SEAT_TRANSACTION,
  sessionSeatsBetween,
  takeSeats,
} from "./experiences.seats";
import { issueTicket } from "./experiences.tickets";

const MINUTE_MS = 60_000;
export type SeatRequest = {
  listingId: string;
  startAt: Date;
  guestCount: number;
  extraChargeIds?: string[];
};
const unavailable = (message: string) => new BookingError(409, "SESSION_UNAVAILABLE", message);
const soldOut = (left: number) =>
  new BookingError(
    409,
    "NOT_ENOUGH_SEATS",
    left > 0
      ? `Only ${left} ${left === 1 ? "seat is" : "seats are"} left at this time.`
      : "This time is fully booked.",
  );

/** Checks one start time against the host's schedule and prices the seats. Seats themselves are counted under a lock later. */
async function checkSession(input: SeatRequest, now: Date) {
  const listing = await prisma.listing.findFirst({
    where: { id: input.listingId, status: "PUBLISHED", listingType: "EXPERIENCE" },
    include: {
      experienceDetails: true,
      provider: true,
      availabilityRules: true,
      extraCharges: { orderBy: [{ isMandatory: "desc" }, { createdAt: "asc" }, { name: "asc" }] },
    },
  });
  const details = listing?.experienceDetails;
  if (!listing || !details)
    throw new BookingError(404, "LISTING_NOT_FOUND", "Published experience not found.");
  if (listing.provider.verificationStatus !== "VERIFIED")
    throw new BookingError(
      409,
      "PROVIDER_NOT_VERIFIED",
      "This host is not able to accept bookings.",
    );
  if (listing.currency !== "BDT")
    throw new BookingError(
      409,
      "LISTING_CURRENCY_UNSUPPORTED",
      "This listing is not configured in BDT.",
    );
  if (
    !Number.isInteger(input.guestCount) ||
    input.guestCount < 1 ||
    input.guestCount > details.maxGuests
  )
    throw new BookingError(
      422,
      "CAPACITY_EXCEEDED",
      `Choose between 1 and ${details.maxGuests} guests.`,
    );
  if (input.startAt <= now)
    throw new BookingError(400, "VALIDATION_ERROR", "Choose a future start time.");
  const bookableFrom = new Date(now.getTime() + details.cutoffMinutes * MINUTE_MS);
  if (input.startAt <= bookableFrom)
    throw unavailable("Booking for this time has closed. Choose a later one.");
  if (input.startAt > latestBookableStart(now))
    throw new BookingError(
      400,
      "VALIDATION_ERROR",
      `Bookings can be made up to ${MAX_ADVANCE_DAYS} days ahead.`,
    );

  const endAt = new Date(input.startAt.getTime() + details.durationMinutes * MINUTE_MS);
  const weekly = weeklyWindows(listing.availabilityRules);
  if (!hasAnyHours(weekly))
    throw unavailable("The host has not opened dates for this experience yet.");
  const scheduleProblem = validateSlotSpan(
    input.startAt,
    endAt,
    weekly,
    details.durationMinutes,
    true,
  );
  if (scheduleProblem) throw unavailable(scheduleProblem);
  if (
    await prisma.blockedPeriod.count({
      where: { listingId: listing.id, startAt: { lt: endAt }, endAt: { gt: input.startAt } },
    })
  )
    throw unavailable("The host is not running this time.");
  try {
    const price = quote({
      price: listing.price,
      perPerson: true,
      pricingUnit: "SESSION",
      durationUnit: "HOUR",
      sessionDurationMinutes: details.durationMinutes,
      startAt: input.startAt,
      endAt,
      guestCount: input.guestCount,
      extras: listing.extraCharges,
      chosenExtraIds: input.extraChargeIds ?? [],
    });
    return { listing, details, endAt, ...price };
  } catch (error) {
    if (error instanceof QuoteError) throw new BookingError(422, error.code, error.message);
    throw error;
  }
}

/** What some seats would cost right now, and whether they are free. Nothing is saved. */
export async function checkSeats(input: SeatRequest, now = new Date()) {
  try {
    const { listing, details, endAt, lines, total } = await checkSession(input, now);
    const sessions = await sessionSeatsBetween(
      prisma,
      { id: listing.id, maxGuests: details.maxGuests },
      input.startAt,
      endAt,
      now,
    );
    const session = sessions.find((item) => item.startAt.getTime() === input.startAt.getTime());
    if (session?.cancelled || sessions.some((item) => item !== session && item.seatsTaken > 0))
      throw unavailable("The host is not running this time.");
    const seatsLeft = session?.seatsLeft ?? details.maxGuests;
    if (seatsLeft < input.guestCount) throw soldOut(seatsLeft);
    return {
      available: true,
      seatsLeft,
      totalPrice: total.toString(),
      currency: "BDT",
      lines: lines.map(serializeQuoteLine),
    };
  } catch (error) {
    if (error instanceof BookingError && error.status === 409)
      return { available: false, reason: error.message };
    throw error;
  }
}

/** Holds seats for ten minutes. The first guest at a start time also creates its session. */
export async function holdSeats(user: BookingUser, input: SeatRequest, idempotencyKey?: string) {
  if (!user.roles.includes(UserRole.CUSTOMER))
    throw new BookingError(403, "FORBIDDEN", "A customer role is required to book.");
  if (idempotencyKey && !/^[\w-]{8,64}$/.test(idempotencyKey))
    throw new BookingError(400, "VALIDATION_ERROR", "Invalid idempotency key.");
  const repeated = async () => {
    const existing = idempotencyKey
      ? await prisma.booking.findUnique({ where: { idempotencyKey }, include: bookingInclude })
      : null;
    if (existing && existing.customerId !== user.id)
      throw new BookingError(
        409,
        "REQUEST_CONFLICT",
        "This idempotency key has already been used.",
      );
    return existing && serialize(existing);
  };
  const before = await repeated();
  if (before) return before;

  const now = new Date();
  const { listing, details, endAt, lines, total } = await checkSession(input, now);
  if (listing.provider.userId === user.id)
    throw new BookingError(403, "OWN_LISTING", "You cannot book your own experience.");
  try {
    const booking = await prisma.$transaction(async (tx) => {
      // Creates the session or picks up the existing one, and locks its row until the end of this transaction.
      const [session] = await tx.$queryRaw<Array<{ id: string; cancelled: boolean }>>`
        INSERT INTO experience_sessions (id, listing_id, start_at, end_at, capacity, updated_at)
        VALUES (${randomUUID()}::uuid, ${listing.id}::uuid, ${input.startAt}, ${endAt}, ${details.maxGuests}, now())
        ON CONFLICT (listing_id, start_at) DO UPDATE SET capacity = GREATEST(${details.maxGuests}, experience_sessions.seats_taken), updated_at = now()
        RETURNING id, cancelled_at IS NOT NULL AS cancelled`;
      if (session.cancelled) throw unavailable("The host is not running this time.");
      await expireSessionHolds(tx, session.id, now);
      // Choosing again replaces the guest's own unpaid hold, so nobody blocks seats twice.
      const previous = await tx.booking.findMany({
        where: {
          sessionId: session.id,
          customerId: user.id,
          status: BookingStatus.AWAITING_PAYMENT,
        },
        select: { id: true, guestCount: true },
      });
      if (previous.length) {
        await tx.booking.updateMany({
          where: { id: { in: previous.map((hold) => hold.id) } },
          data: { status: BookingStatus.CANCELLED, expiresAt: null },
        });
        await returnSeats(
          tx,
          session.id,
          previous.reduce((sum, hold) => sum + hold.guestCount, 0),
        );
      }
      // Sessions made before the host changed the length can overlap the new start times.
      if (
        await tx.experienceSession.count({
          where: {
            listingId: listing.id,
            id: { not: session.id },
            seatsTaken: { gt: 0 },
            startAt: { lt: endAt },
            endAt: { gt: input.startAt },
          },
        })
      )
        throw unavailable("The host is not running this time.");
      if (!(await takeSeats(tx, session.id, input.guestCount))) {
        const { capacity, seatsTaken } = await tx.experienceSession.findUniqueOrThrow({
          where: { id: session.id },
        });
        throw soldOut(capacity - seatsTaken);
      }
      await tx.experienceSession.update({ where: { id: session.id }, data: { endAt } });
      return tx.booking.create({
        data: {
          bookingReference: `RN-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
          idempotencyKey,
          listingId: listing.id,
          sessionId: session.id,
          customerId: user.id,
          startAt: input.startAt,
          endAt,
          guestCount: input.guestCount,
          totalPrice: total,
          lines: { create: lines.map((line, position) => ({ position, ...line })) },
          currency: "BDT",
          status: BookingStatus.AWAITING_PAYMENT,
          expiresAt: new Date(now.getTime() + HOLD_MINUTES * MINUTE_MS),
        },
        include: bookingInclude,
      });
    }, SEAT_TRANSACTION);
    return serialize(booking);
  } catch (error) {
    // The same request sent twice at once: the loser returns the winner's booking.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const winner = await repeated();
      if (winner) return winner;
    }
    throw error;
  }
}

/** Gives a newly confirmed booking its ticket, and tells the guest and the host. */
export async function announceConfirmed(tx: Prisma.TransactionClient, booking: BookingResult) {
  await issueTicket(tx, booking.id);
  await tx.notification.createMany({
    data: [
      {
        userId: booking.customerId,
        title: "Booking confirmed",
        message: `Your seats for ${booking.listing.title} are confirmed.`,
        notificationType: NotificationType.BOOKING,
        relatedEntityType: "BOOKING",
        relatedEntityId: booking.id,
      },
      {
        userId: booking.listing.provider.userId,
        title: "New guests",
        message: `${booking.guestCount} ${booking.guestCount === 1 ? "guest" : "guests"} joined ${booking.listing.title}.`,
        notificationType: NotificationType.BOOKING,
        relatedEntityType: "BOOKING",
        relatedEntityId: booking.id,
      },
    ],
  });
}

/** Turns a hold into a booking when no payment is involved. Paid checkouts are settled in the payments module. */
async function confirmHold(tx: Prisma.TransactionClient, bookingId: string, now: Date) {
  const booking = await tx.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: bookingInclude,
  });
  if (booking.sessionId) await lockSession(tx, booking.sessionId);
  const changed = await tx.booking.updateMany({
    where: { id: bookingId, status: BookingStatus.AWAITING_PAYMENT, expiresAt: { gt: now } },
    data: { status: BookingStatus.CONFIRMED, expiresAt: null },
  });
  if (!changed.count)
    throw new BookingError(
      409,
      "HOLD_EXPIRED",
      "These seats are no longer held for you. Choose a time again.",
    );
  await announceConfirmed(tx, booking);
  return tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: bookingInclude });
}

/** Prototype stand-in for a payment. Off unless SIMULATED_PAYMENTS=true, so a real deployment never gives seats away. */
export const simulatedPaymentsOn = () => process.env.SIMULATED_PAYMENTS === "true";
export async function confirmWithoutPayment(user: BookingUser, bookingId: string) {
  if (!simulatedPaymentsOn())
    throw new BookingError(
      503,
      "PAYMENTS_NOT_CONFIGURED",
      "Payments are not set up yet, so seats cannot be confirmed.",
    );
  const owned = await prisma.booking.findFirst({
    where: { id: bookingId, customerId: user.id, sessionId: { not: null } },
    select: { id: true, status: true },
  });
  if (!owned) throw new BookingError(404, "BOOKING_NOT_FOUND", "Booking not found.");
  if (owned.status === BookingStatus.CONFIRMED)
    return serialize(
      await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: bookingInclude }),
    );
  return serialize(
    await prisma.$transaction((tx) => confirmHold(tx, bookingId, new Date()), SEAT_TRANSACTION),
  );
}

function requireHost(user: BookingUser) {
  if (
    !user.roles.includes(UserRole.PROVIDER) ||
    user.providerProfile?.verificationStatus !== "VERIFIED"
  )
    throw new BookingError(403, "FORBIDDEN", "A verified host account is required.");
}

/** The host's sessions that have not ended, with the confirmed guests of each. Unpaid holds show only as a number. */
export async function listHostSessions(user: BookingUser, now = new Date()) {
  requireHost(user);
  const sessions = await prisma.experienceSession.findMany({
    where: {
      listing: { provider: { userId: user.id } },
      endAt: { gt: now },
      OR: [{ cancelledAt: { not: null } }, { seatsTaken: { gt: 0 } }],
    },
    include: {
      listing: { select: { id: true, title: true } },
      bookings: {
        where: {
          OR: [
            { status: BookingStatus.CONFIRMED },
            { status: BookingStatus.AWAITING_PAYMENT, expiresAt: { gt: now } },
          ],
        },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          status: true,
          guestCount: true,
          bookingReference: true,
          checkedInAt: true,
          customer: { select: { firstName: true, lastName: true } },
        },
      },
    },
    orderBy: { startAt: "asc" },
    take: 100,
  });
  return sessions.map((session) => {
    const confirmed = session.bookings.filter(
      (booking) => booking.status === BookingStatus.CONFIRMED,
    );
    const seats = (items: typeof session.bookings) =>
      items.reduce((sum, booking) => sum + booking.guestCount, 0);
    return {
      id: session.id,
      listing: session.listing,
      startAt: session.startAt,
      endAt: session.endAt,
      capacity: session.capacity,
      cancelled: session.cancelledAt !== null,
      confirmedSeats: seats(confirmed),
      heldSeats: seats(session.bookings) - seats(confirmed),
      guests: confirmed.map((booking) => ({
        bookingId: booking.id,
        reference: booking.bookingReference,
        name: [booking.customer.firstName, booking.customer.lastName].filter(Boolean).join(" "),
        guestCount: booking.guestCount,
        checkedInAt: booking.checkedInAt,
      })),
    };
  });
}

/** The host calls off one session: every guest is told, and the time closes for new bookings. */
export async function cancelSession(
  user: BookingUser,
  sessionId: string,
  reason: string,
  now = new Date(),
) {
  requireHost(user);
  const owned = await prisma.experienceSession.findFirst({
    where: { id: sessionId, listing: { provider: { userId: user.id } } },
    include: { listing: { select: { title: true } } },
  });
  if (!owned) throw new BookingError(404, "SESSION_NOT_FOUND", "Session not found.");
  if (owned.startAt <= now)
    throw new BookingError(
      409,
      "SESSION_STARTED",
      "A session that has started cannot be cancelled.",
    );
  return prisma.$transaction(async (tx) => {
    await lockSession(tx, sessionId);
    const changed = await tx.experienceSession.updateMany({
      where: { id: sessionId, cancelledAt: null },
      data: { cancelledAt: now, seatsTaken: 0 },
    });
    if (!changed.count)
      throw new BookingError(409, "SESSION_CANCELLED", "This session is already cancelled.");
    const bookings = await tx.booking.findMany({
      where: {
        sessionId,
        status: { in: [BookingStatus.AWAITING_PAYMENT, BookingStatus.CONFIRMED] },
      },
      select: { id: true, customerId: true },
    });
    await tx.booking.updateMany({
      where: { id: { in: bookings.map((booking) => booking.id) } },
      data: { status: BookingStatus.CANCELLED, expiresAt: null },
    });
    for (const booking of bookings)
      await refundBooking(tx, booking.id, 1, "The host cancelled the session.");
    await tx.bookingCancellation.createMany({
      data: bookings.map((booking) => ({
        bookingId: booking.id,
        requestedBy: user.id,
        reason,
        status: CancellationStatus.COMPLETED,
        decisionNote: "Cancelled by the host.",
        decidedAt: now,
      })),
    });
    await tx.notification.createMany({
      data: bookings.map((booking) => ({
        userId: booking.customerId,
        title: "The host cancelled",
        message: `${owned.listing.title} will not run at the time you booked. Reason: ${reason}`,
        notificationType: NotificationType.BOOKING,
        relatedEntityType: "BOOKING",
        relatedEntityId: booking.id,
      })),
    });
    return { id: sessionId, cancelledBookings: bookings.length };
  }, SEAT_TRANSACTION);
}
