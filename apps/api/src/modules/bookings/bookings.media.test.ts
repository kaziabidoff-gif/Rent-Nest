import assert from "node:assert/strict";
import test from "node:test";
import { createMediaPresenter } from "../media/media.presenter";
import type { MediaStorage } from "../media/media.storage";
import type { BookingResult } from "./bookings.service";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const fakeStorage = {
  isConfigured: () => true,
  publicUrlFor: () => null,
  createPresignedDownloadUrl: async (key: string) => `https://signed.test/${key}?sig=1`,
} as unknown as MediaStorage;

test("presentBooking signs primary image URL, omits storageKey, and keeps address private", async () => {
  const { presentBooking } = await import("./bookings.service");
  const { presentMedia } = createMediaPresenter(fakeStorage);
  const now = new Date("2026-12-26T06:00:00Z");
  const booking = {
    id: "00000000-0000-4000-8000-000000000001",
    bookingReference: "RN-TEST1234",
    idempotencyKey: "secret-key",
    listingId: "00000000-0000-4000-8000-000000000002",
    sessionId: null,
    customerId: "00000000-0000-4000-8000-000000000003",
    startAt: now,
    endAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
    guestCount: 2,
    totalPrice: { toString: () => "2400.00" },
    currency: "BDT",
    status: "AWAITING_PAYMENT",
    instant: false,
    providerResponseAt: null,
    expiresAt: null,
    ticketCode: "ABC123",
    commissionRate: null,
    checkedInAt: null,
    payoutId: null,
    createdAt: now,
    updatedAt: now,
    listing: {
      id: "00000000-0000-4000-8000-000000000002",
      title: "Rooftop venue",
      city: "Dhaka",
      area: "Banani",
      price: { toString: () => "1200.00" },
      currency: "BDT",
      address: "House 12, Secret Road",
      listingType: "SHORT_TERM",
      shortTermDetails: { pricingUnit: "HOUR", durationUnit: "HOUR" },
      media: [
        {
          id: "00000000-0000-4000-8000-000000000004",
          listingId: "00000000-0000-4000-8000-000000000002",
          storageKey: "listings/x/cover.jpg",
          fileUrl: null,
          mediaType: "IMAGE",
          isPrimary: true,
          displayOrder: 0,
          isPending: false,
          createdAt: now,
        },
      ],
      experienceDetails: null,
      provider: { userId: "00000000-0000-4000-8000-000000000005" },
    },
    customer: { id: "00000000-0000-4000-8000-000000000003", firstName: "Asha", lastName: null },
    lines: [],
    cancellations: [],
    payments: [],
  } as unknown as BookingResult;

  const result = await presentBooking(booking, false, presentMedia);
  assert.equal(result.listing.media[0]?.fileUrl, "https://signed.test/listings/x/cover.jpg?sig=1");
  assert.equal("storageKey" in (result.listing.media[0] ?? {}), false);
  assert.equal("address" in result.listing, false);
  assert.equal(result.listing.shortTermDetails?.pricingUnit, "HOUR");
  assert.equal(result.listing.shortTermDetails?.durationUnit, "HOUR");
});
