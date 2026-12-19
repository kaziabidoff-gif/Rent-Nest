import { Router } from "express";
import { prisma } from "../../core/db";
import { rateLimit } from "../../core/rate-limit";
import { rerank } from "./cohere";

const router = Router();
const include = { media: { orderBy: { displayOrder: "asc" as const }, take: 1 }, longTermDetails: true, amenities: { include: { amenity: true } } };

// Public endpoint that calls a paid AI service, so it is rate limited per client.
router.post("/", rateLimit({ windowMs: 60_000, max: 10 }), rateLimit({ windowMs: 60 * 60_000, max: 60 }), async (req, res) => {
  const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
  if (!query || query.length > 1000) return res.status(400).json({ success: false, error: { code: "INVALID_QUERY", message: "Enter search requirements (up to 1,000 characters)." } });
  const filters = req.body?.filters ?? {};
  const maxPrice = filters.maxPrice === undefined || filters.maxPrice === "" ? undefined : Number(filters.maxPrice);
  const bedrooms = filters.bedrooms === undefined || filters.bedrooms === "" ? undefined : Number(filters.bedrooms);
  if ((maxPrice !== undefined && (!Number.isFinite(maxPrice) || maxPrice < 1)) || (bedrooms !== undefined && (!Number.isInteger(bedrooms) || bedrooms < 0 || bedrooms > 20))) return res.status(400).json({ success: false, error: { code: "INVALID_FILTER", message: "Check the budget and bedroom filters." } });
  const city = typeof filters.city === "string" ? filters.city.trim().slice(0, 100) : "";
  try {
    const listings = await prisma.listing.findMany({ where: { status: "PUBLISHED", listingType: "LONG_TERM", ...(maxPrice === undefined ? {} : { price: { lte: maxPrice } }), ...(city ? { OR: [{ city: { contains: city, mode: "insensitive" } }, { area: { contains: city, mode: "insensitive" } }] } : {}), ...(bedrooms === undefined ? {} : { longTermDetails: { bedrooms: { gte: bedrooms } } }) }, include, orderBy: { publishedAt: "desc" }, take: 100 });
    if (!listings.length) return res.json({ success: true, data: [] });
    const docs = listings.map(l => [l.title, l.description, l.propertyType, l.area, l.city, `Rent ${l.price} ${l.currency} monthly`, `${l.longTermDetails?.bedrooms ?? "Unknown"} bedrooms`, l.longTermDetails?.furnished ? "Furnished" : "Unfurnished or unspecified", l.amenities.map(a => a.amenity.name).join(", ")].filter(Boolean).join(". "));
    const ranked = await rerank(query, docs);
    const data = ranked.filter(r => r.index >= 0 && r.index < listings.length).map(r => {
      const l = listings[r.index];
      const amenities = l.amenities.map(a => a.amenity.name);
      const reasons = [maxPrice !== undefined && Number(l.price) <= maxPrice ? "within your budget" : "", bedrooms !== undefined && (l.longTermDetails?.bedrooms ?? 0) >= bedrooms ? `${l.longTermDetails?.bedrooms} bedrooms` : "", city && `${l.area ? `${l.area}, ` : ""}${l.city}`, amenities.length ? `includes ${amenities.slice(0, 3).join(", ")}` : ""].filter(Boolean);
      return { id: l.id, title: l.title, description: l.description, propertyType: l.propertyType, city: l.city, area: l.area, price: l.price.toString(), currency: l.currency, bedrooms: l.longTermDetails?.bedrooms ?? null, amenities, imageUrl: l.media[0]?.fileUrl ?? null, score: r.relevance_score, reason: reasons.length ? `Matches your search and ${reasons.join(", ")}.` : "Description and property details are semantically relevant to your search." };
    });
    return res.json({ success: true, data });
  } catch (error) {
    const code = error instanceof Error ? error.message : "COHERE_UNAVAILABLE";
    return res.status(code === "COHERE_NOT_CONFIGURED" ? 503 : 502).json({ success: false, error: { code, message: code === "COHERE_NOT_CONFIGURED" ? "AI matching is not configured." : "AI matching is temporarily unavailable. Please try again." } });
  }
});
export default router;
