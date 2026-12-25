import assert from "node:assert/strict";
import test from "node:test";
import { createMediaPresenter } from "../media/media.presenter";
import type { MediaStorage } from "../media/media.storage";
import type { presentVisit as presentVisitFn } from "./visits.service";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

const fakeStorage = {
  isConfigured: () => true,
  publicUrlFor: () => null,
  createPresignedDownloadUrl: async (key: string) => `https://signed.test/${key}?sig=1`,
} as unknown as MediaStorage;

test("presentVisit signs primary image URL, omits storageKey, and hides address before approval", async () => {
  const { presentVisit } = await import("./visits.service");
  const { presentMedia } = createMediaPresenter(fakeStorage);
  const now = new Date("2026-12-26T06:00:00Z");
  const makeVisit = (status: "REQUESTED" | "APPROVED") =>
    ({
      id: "00000000-0000-4000-8000-000000000010",
      requestKey: null,
      inquiryId: "00000000-0000-4000-8000-000000000011",
      customerId: "00000000-0000-4000-8000-000000000012",
      providerId: "00000000-0000-4000-8000-000000000013",
      scheduledAt: now,
      status,
      notes: null,
      proposedAt: null,
      proposalPreviousStatus: null,
      cancellationPreviousStatus: null,
      createdAt: now,
      updatedAt: now,
      inquiry: {
        id: "00000000-0000-4000-8000-000000000011",
        listing: {
          id: "00000000-0000-4000-8000-000000000014",
          title: "Sunny flat",
          address: "House 7, Private Lane",
          city: "Dhaka",
          area: "Dhanmondi",
          media: [
            {
              id: "00000000-0000-4000-8000-000000000015",
              listingId: "00000000-0000-4000-8000-000000000014",
              storageKey: "listings/y/cover.jpg",
              fileUrl: null,
              mediaType: "IMAGE",
              isPrimary: true,
              displayOrder: 0,
              isPending: false,
              createdAt: now,
            },
          ],
        },
      },
      customer: { id: "c", firstName: "Asha", lastName: null },
      provider: { id: "p", firstName: "Karim", lastName: null },
      events: [],
    }) as Parameters<typeof presentVisitFn>[0];

  const requested = await presentVisit(makeVisit("REQUESTED"), presentMedia);
  assert.equal(
    requested.inquiry.listing.media[0]?.fileUrl,
    "https://signed.test/listings/y/cover.jpg?sig=1",
  );
  assert.equal("storageKey" in (requested.inquiry.listing.media[0] ?? {}), false);
  assert.equal(requested.inquiry.listing.address, null);

  const approved = await presentVisit(makeVisit("APPROVED"), presentMedia);
  assert.equal(approved.inquiry.listing.address, "House 7, Private Lane");
});
