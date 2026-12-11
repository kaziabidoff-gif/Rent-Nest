import { Router } from "express";
import { ListingStatus, ListingType } from "@prisma/client";
import { prisma } from "../db";
import { listingInclude, serializeListing } from "./serializers";
import { isUuid } from "./validation";

/** Mounted at /api/v1/listings. Public: only PUBLISHED listings are visible. */
const router = Router();

router.get("/", async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
  const listingType = req.query.type === "LONG_TERM" || req.query.type === "SHORT_TERM" ? (req.query.type as ListingType) : undefined;
  const where = {
    status: ListingStatus.PUBLISHED,
    ...(listingType ? { listingType } : {}),
    ...(city ? { city: { contains: city, mode: "insensitive" as const } } : {}),
    ...(query ? { OR: [{ title: { contains: query, mode: "insensitive" as const } }, { description: { contains: query, mode: "insensitive" as const } }, { area: { contains: query, mode: "insensitive" as const } }] } : {}),
  };

  try {
    const listings = await prisma.listing.findMany({ where, include: listingInclude, orderBy: { publishedAt: "desc" }, take: 50 });
    return res.json({ success: true, data: listings.map(serializeListing) });
  } catch {
    return res.status(503).json({ success: false, error: { code: "LISTINGS_UNAVAILABLE", message: "Listings are temporarily unavailable." } });
  }
});

router.get("/:id", async (req, res) => {
  const notFound = { success: false, error: { code: "LISTING_NOT_FOUND", message: "Listing not found." } };
  if (!isUuid(req.params.id)) return res.status(404).json(notFound);

  try {
    const listing = await prisma.listing.findFirst({ where: { id: req.params.id, status: ListingStatus.PUBLISHED }, include: listingInclude });
    if (!listing) return res.status(404).json(notFound);
    return res.json({ success: true, data: serializeListing(listing) });
  } catch {
    return res.status(503).json({ success: false, error: { code: "LISTING_UNAVAILABLE", message: "This listing is temporarily unavailable." } });
  }
});

export default router;
