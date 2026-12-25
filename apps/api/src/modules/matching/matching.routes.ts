import { Router } from "express";
import { prisma } from "../../core/db";
import { rankByCommute, RoutesApiError } from "./matching.google-routes";

const router = Router();
const include = {
  media: { where: { isPending: false }, orderBy: { displayOrder: "asc" as const }, take: 1 },
  longTermDetails: true,
  amenities: { include: { amenity: true } },
};
const travelModes = ["DRIVE", "TRANSIT", "WALK", "BICYCLE"] as const;
const requestBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string) {
  const now = Date.now();
  let bucket = requestBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + 60_000 };
    requestBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  if (requestBuckets.size > 500)
    for (const [key, value] of requestBuckets) if (value.resetAt <= now) requestBuckets.delete(key);
  return bucket.count > 5;
}

router.post("/", async (req, res) => {
  if (rateLimited(req.ip || req.socket.remoteAddress || "unknown"))
    return res.status(429).json({
      success: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many commute searches. Please try again in a minute.",
      },
    });
  const destination = typeof req.body?.destination === "string" ? req.body.destination.trim() : "";
  if (destination.length < 2 || destination.length > 300)
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_DESTINATION",
        message: "Enter a destination between 2 and 300 characters.",
      },
    });
  const travelMode = req.body?.travelMode;
  if (
    typeof travelMode !== "string" ||
    !travelModes.includes(travelMode as (typeof travelModes)[number])
  )
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_TRAVEL_MODE",
        message: "Choose driving, transit, walking or cycling.",
      },
    });
  const filters = req.body?.filters ?? {};
  const maxPrice =
    filters.maxPrice === undefined || filters.maxPrice === ""
      ? undefined
      : Number(filters.maxPrice);
  const bedrooms =
    filters.bedrooms === undefined || filters.bedrooms === ""
      ? undefined
      : Number(filters.bedrooms);
  if (
    (maxPrice !== undefined && (!Number.isFinite(maxPrice) || maxPrice < 1)) ||
    (bedrooms !== undefined && (!Number.isInteger(bedrooms) || bedrooms < 0 || bedrooms > 20))
  )
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_FILTER", message: "Check the budget and bedroom filters." },
    });
  const city = typeof filters.city === "string" ? filters.city.trim().slice(0, 100) : "";
  try {
    const listings = await prisma.listing.findMany({
      where: {
        status: "PUBLISHED",
        listingType: "LONG_TERM",
        latitude: { not: null },
        longitude: { not: null },
        ...(maxPrice === undefined ? {} : { price: { lte: maxPrice } }),
        ...(city
          ? {
              OR: [
                { city: { contains: city, mode: "insensitive" } },
                { area: { contains: city, mode: "insensitive" } },
              ],
            }
          : {}),
        ...(bedrooms === undefined ? {} : { longTermDetails: { bedrooms: { gte: bedrooms } } }),
      },
      include,
      orderBy: { publishedAt: "desc" },
      take: 20,
    });
    if (!listings.length) return res.json({ success: true, data: [] });
    const routeListings = listings.map((listing) => ({
      ...listing,
      latitude: Number(listing.latitude),
      longitude: Number(listing.longitude),
    }));
    const ranked = await rankByCommute(
      routeListings,
      destination,
      travelMode as (typeof travelModes)[number],
    );
    const data = ranked.map(({ listing: l, route }) => {
      const amenities = l.amenities.map((a) => a.amenity.name);
      const reasons = [
        maxPrice !== undefined ? "within your budget" : "",
        bedrooms !== undefined ? `${l.longTermDetails?.bedrooms ?? 0} bedrooms` : "",
        city ? `${l.area ? `${l.area}, ` : ""}${l.city}` : "",
      ].filter(Boolean);
      return {
        id: l.id,
        title: l.title,
        description: l.description,
        propertyType: l.propertyType,
        city: l.city,
        area: l.area,
        price: l.price.toString(),
        currency: l.currency,
        bedrooms: l.longTermDetails?.bedrooms ?? null,
        amenities,
        imageUrl: l.media[0]?.fileUrl ?? null,
        commuteSeconds: route.durationSeconds,
        commuteDistanceMeters: route.distanceMeters,
        travelMode,
        reason: `About ${Math.max(1, Math.round(route.durationSeconds / 60))} minutes away${reasons.length ? `; ${reasons.join(", ")}` : ""}.`,
      };
    });
    return res.json({ success: true, data });
  } catch (error) {
    if (error instanceof RoutesApiError)
      return res
        .status(error.status)
        .json({ success: false, error: { code: error.code, message: error.message } });
    return res.status(503).json({
      success: false,
      error: {
        code: "MATCHING_UNAVAILABLE",
        message: "Property matches are temporarily unavailable. Please try again.",
      },
    });
  }
});
export default router;
