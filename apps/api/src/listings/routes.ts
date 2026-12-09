import { Router } from "express";
import { Prisma, ListingType } from "@prisma/client";
import { prisma } from "../db";

const router = Router();

const listingInclude = {
  media: { orderBy: { displayOrder: "asc" as const }, take: 1 },
  longTermDetails: true,
  shortTermDetails: true,
  amenities: { include: { amenity: true } },
};

type ListingWithDetails = Prisma.ListingGetPayload<{ include: typeof listingInclude }>;

function serializeListing(listing: ListingWithDetails) {
  const { latitude: _latitude, longitude: _longitude, publicLatitude, publicLongitude, ...safeListing } = listing;
  return {
    ...safeListing,
    price: listing.price.toString(),
    publicLatitude: publicLatitude?.toString() ?? null,
    publicLongitude: publicLongitude?.toString() ?? null,
    longTermDetails: listing.longTermDetails
      ? { ...listing.longTermDetails, floorAreaSqft: listing.longTermDetails.floorAreaSqft?.toString() ?? null, securityDeposit: listing.longTermDetails.securityDeposit?.toString() ?? null }
      : null,
    media: listing.media.map(({ storageKey: _storageKey, ...media }) => media),
    amenities: listing.amenities.map(({ amenity }) => amenity),
  };
}

function numberParam(value: unknown, min: number, max: number) {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
}

router.get("/", async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
  const listingType = req.query.type === "LONG_TERM" || req.query.type === "SHORT_TERM" ? (req.query.type as ListingType) : undefined;
  const north = numberParam(req.query.north, -90, 90);
  const south = numberParam(req.query.south, -90, 90);
  const east = numberParam(req.query.east, -180, 180);
  const west = numberParam(req.query.west, -180, 180);
  const hasBounds = [north, south, east, west].every((value) => value !== undefined) && north! >= south!;
  if ([req.query.north, req.query.south, req.query.east, req.query.west].some(Boolean) && !hasBounds) {
    return res.status(400).json({ success: false, error: { code: "INVALID_BOUNDS", message: "Map bounds are invalid." } });
  }
  const where = {
    status: "PUBLISHED" as const,
    ...(listingType ? { listingType } : {}),
    ...(city ? { city: { contains: city, mode: "insensitive" as const } } : {}),
    ...(query ? { OR: [{ title: { contains: query, mode: "insensitive" as const } }, { description: { contains: query, mode: "insensitive" as const } }, { area: { contains: query, mode: "insensitive" as const } }] } : {}),
    ...(hasBounds ? { publicLatitude: { gte: south, lte: north }, publicLongitude: { gte: west, lte: east } } : {}),
  };

  try {
    const listings = await prisma.listing.findMany({ where, include: listingInclude, orderBy: { publishedAt: "desc" }, take: 50 }) as ListingWithDetails[];
    return res.json({ success: true, data: listings.map(serializeListing) });
    } catch (error) {
    console.error("[GET /listings] Failed to fetch listings:", error);
    return res.status(503).json({
      success: false,
      error: {
        code: "LISTINGS_UNAVAILABLE",
        message: "Listings are temporarily unavailable.",
      },
    });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const listing = await prisma.listing.findFirst({ where: { id: req.params.id, status: "PUBLISHED" }, include: listingInclude });
    if (!listing) return res.status(404).json({ success: false, error: { code: "LISTING_NOT_FOUND", message: "Listing not found." } });
    return res.json({ success: true, data: serializeListing(listing) });
    } catch (error) {
    console.error("[GET /listings/:id] Failed to fetch listing:", error);
    return res.status(500).json({
      success: false,
      error: {
        code: "LISTING_LOOKUP_FAILED",
        message: "The listing could not be loaded.",
      },
    });
  }
});

export default router;
