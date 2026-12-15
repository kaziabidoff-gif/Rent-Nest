import { Router } from "express";
import { Prisma, ListingType } from "@prisma/client";
import { prisma } from "../db";

const router = Router();

const listingInclude = {
  media: { orderBy: { displayOrder: "asc" as const }, take: 1 },
  longTermDetails: true,
  shortTermDetails: true,
  amenities: { include: { amenity: true } },
  provider: { select: { businessName: true, user: { select: { firstName: true, lastName: true } } } },
};

type ListingWithDetails = Prisma.ListingGetPayload<{ include: typeof listingInclude }>;

function serializeListing(listing: ListingWithDetails) {
  return {
    ...listing,
    provider: { displayName: listing.provider.businessName ?? [listing.provider.user.firstName, listing.provider.user.lastName].filter(Boolean).join(" ") },
    price: listing.price.toString(),
    latitude: listing.latitude?.toString() ?? null,
    longitude: listing.longitude?.toString() ?? null,
    longTermDetails: listing.longTermDetails
      ? { ...listing.longTermDetails, floorAreaSqft: listing.longTermDetails.floorAreaSqft?.toString() ?? null, securityDeposit: listing.longTermDetails.securityDeposit?.toString() ?? null }
      : null,
    media: listing.media.map(({ storageKey: _storageKey, ...media }) => media),
    amenities: listing.amenities.map(({ amenity }) => amenity),
  };
}

router.get("/", async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
  const listingType = req.query.type === "LONG_TERM" || req.query.type === "SHORT_TERM" ? (req.query.type as ListingType) : undefined;
  const where = {
    status: "PUBLISHED" as const,
    ...(listingType ? { listingType } : {}),
    ...(city ? { city: { contains: city, mode: "insensitive" as const } } : {}),
    ...(query ? { OR: [{ title: { contains: query, mode: "insensitive" as const } }, { description: { contains: query, mode: "insensitive" as const } }, { area: { contains: query, mode: "insensitive" as const } }] } : {}),
  };

  try {
    const listings = await prisma.listing.findMany({ where, include: listingInclude, orderBy: { publishedAt: "desc" }, take: 50 }) as ListingWithDetails[];
    return res.json({ success: true, data: listings.map(serializeListing) });
  } catch {
    return res.status(503).json({ success: false, error: { code: "LISTINGS_UNAVAILABLE", message: "Listings are temporarily unavailable." } });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const listing = await prisma.listing.findFirst({ where: { id: req.params.id, status: "PUBLISHED" }, include: listingInclude });
    if (!listing) return res.status(404).json({ success: false, error: { code: "LISTING_NOT_FOUND", message: "Listing not found." } });
    return res.json({ success: true, data: serializeListing(listing) });
  } catch {
    return res.status(404).json({ success: false, error: { code: "LISTING_NOT_FOUND", message: "Listing not found." } });
  }
});

export default router;
