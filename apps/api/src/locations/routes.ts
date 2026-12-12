import { Router, type Response } from "express";
import { rateLimit } from "../lib/rate-limit";
import { findFacilities, isFacilityCategory, searchLocations, UpstreamUnavailableError } from "./service";

const router = Router();

function sendError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ success: false, error: { code, message } });
}

router.get("/locations/search", rateLimit({ windowMs: 60_000, max: 30 }), async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (query.length < 2 || query.length > 120) return sendError(res, 400, "INVALID_QUERY", "Enter a location to search.");

  try {
    return res.json({ success: true, data: await searchLocations(query) });
  } catch (error) {
    if (!(error instanceof UpstreamUnavailableError)) console.error("[GET /locations/search] Unexpected error:", error);
    return sendError(res, 503, "GEOCODING_UNAVAILABLE", "Location search is temporarily unavailable.");
  }
});

router.get("/map/facilities", rateLimit({ windowMs: 60_000, max: 20 }), async (req, res) => {
  const north = Number(req.query.north);
  const south = Number(req.query.south);
  const east = Number(req.query.east);
  const west = Number(req.query.west);
  const validBounds =
    [north, south, east, west].every(Number.isFinite) &&
    north <= 90 && south >= -90 && east <= 180 && west >= -180 &&
    north > south && east > west &&
    north - south <= 1 && east - west <= 1;
  if (!validBounds) return sendError(res, 400, "INVALID_BOUNDS", "Facility bounds are invalid or too large.");

  const requested = typeof req.query.categories === "string" ? req.query.categories.split(",").map((item) => item.trim()).filter(Boolean) : [];
  const categories = requested.filter(isFacilityCategory);

  try {
    return res.json({ success: true, data: await findFacilities({ north, south, east, west }, categories) });
  } catch (error) {
    if (!(error instanceof UpstreamUnavailableError)) console.error("[GET /map/facilities] Unexpected error:", error);
    return sendError(res, 503, "FACILITIES_UNAVAILABLE", "Nearby facilities could not be loaded.");
  }
});

export default router;
