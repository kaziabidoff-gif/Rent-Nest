import { Router, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { rateLimit } from "../../core/rate-limit";
import { isUuid } from "../../core/uuid";
import { activeCategories, resolveCategories } from "./neighbourhood.categories";
import { config, DEFAULT_RADIUS_M, INSIGHT_RADII } from "./neighbourhood.config";
import { UpstreamUnavailableError } from "./neighbourhood.overpass";
import { createNeighbourhoodService, SOURCE } from "./neighbourhood.service";

function sendError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ success: false, error: { code, message } });
}

const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);

/** Parses `categories`; undefined means "not supplied". */
function parseCategories(raw: unknown) {
  const text = first(raw);
  if (typeof text !== "string") return { supplied: false as const, ...resolveCategories([]) };
  return {
    supplied: true as const,
    ...resolveCategories(
      text
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  };
}

export function createNeighbourhoodRouter(
  database: PrismaClient = prisma,
  service = createNeighbourhoodService(),
) {
  const router = Router();

  router.get("/neighbourhood/categories", rateLimit(config.rateLimits.categories), (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.json({
      success: true,
      data: activeCategories().map((c) => ({
        id: c.id,
        label: c.label.en,
        labelBn: c.label.bn,
        order: c.order,
        defaultEnabled: true,
      })),
    });
  });

  router.get("/listings/:id/insights", rateLimit(config.rateLimits.insights), async (req, res) => {
    const id = first(req.params.id);
    if (!isUuid(id)) return sendError(res, 404, "LISTING_NOT_FOUND", "Listing not found.");

    const radiusRaw = first(req.query.radius);
    const radius = radiusRaw === undefined ? DEFAULT_RADIUS_M : Number(radiusRaw);
    if (!(INSIGHT_RADII as readonly number[]).includes(radius))
      return sendError(
        res,
        400,
        "INVALID_RADIUS",
        `Radius must be one of ${INSIGHT_RADII.join(", ")} metres.`,
      );

    const parsed = parseCategories(req.query.categories);
    if (parsed.invalid.length)
      return sendError(res, 400, "INVALID_CATEGORY", "One or more categories are not supported.");
    const requested = parsed.supplied ? parsed.categories : activeCategories();

    try {
      // Only the public coordinates are selected; private latitude/longitude are never read.
      const listing = await database.listing.findFirst({
        where: { id, status: "PUBLISHED" },
        select: { id: true, publicLatitude: true, publicLongitude: true },
      });
      if (!listing) return sendError(res, 404, "LISTING_NOT_FOUND", "Listing not found.");
      if (listing.publicLatitude === null || listing.publicLongitude === null) {
        return res.json({
          success: true,
          data: {
            status: "no_location",
            listingId: listing.id,
            radiusMeters: radius,
            categories: [],
            source: SOURCE,
          },
        });
      }
      const result = await service.getInsightsAround(
        { latitude: Number(listing.publicLatitude), longitude: Number(listing.publicLongitude) },
        radius,
        requested,
      );
      return res.json({ success: true, data: { status: "ok", listingId: listing.id, ...result } });
    } catch (error) {
      if (error instanceof UpstreamUnavailableError)
        return sendError(res, 503, "INSIGHTS_UNAVAILABLE", "Nearby places could not be loaded.");
      console.error(
        "[GET /listings/:id/insights] Unexpected error:",
        error instanceof Error ? error.message : "unknown",
      );
      return sendError(res, 503, "INSIGHTS_UNAVAILABLE", "Nearby places could not be loaded.");
    }
  });

  router.get("/map/facilities", rateLimit(config.rateLimits.facilities), async (req, res) => {
    const [north, south, east, west] = ["north", "south", "east", "west"].map((key) =>
      Number(first(req.query[key]) ?? NaN),
    );
    const maxSpan = config.mapMaxSpanDeg;
    const validBounds =
      [north, south, east, west].every(Number.isFinite) &&
      north <= 90 &&
      south >= -90 &&
      east <= 180 &&
      west >= -180 &&
      north > south &&
      east > west &&
      north - south <= maxSpan &&
      east - west <= maxSpan;
    if (!validBounds)
      return sendError(
        res,
        400,
        "INVALID_BOUNDS",
        "Facility bounds are invalid or too large. Zoom in and try again.",
      );

    const parsed = parseCategories(req.query.categories);
    if (parsed.invalid.length)
      return sendError(res, 400, "INVALID_CATEGORY", "One or more categories are not supported.");

    const latRaw = first(req.query.originLat);
    const lngRaw = first(req.query.originLng);
    let origin: { latitude: number; longitude: number } | undefined;
    if (latRaw !== undefined || lngRaw !== undefined) {
      const latitude = Number(latRaw ?? NaN);
      const longitude = Number(lngRaw ?? NaN);
      if (
        latRaw === undefined ||
        lngRaw === undefined ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      ) {
        return sendError(
          res,
          400,
          "INVALID_ORIGIN",
          "originLat and originLng must be provided together as valid coordinates.",
        );
      }
      origin = { latitude, longitude };
    }

    try {
      return res.json({
        success: true,
        data: await service.getFacilitiesInBounds(
          { north, south, east, west },
          parsed.categories,
          origin,
        ),
      });
    } catch (error) {
      if (!(error instanceof UpstreamUnavailableError))
        console.error(
          "[GET /map/facilities] Unexpected error:",
          error instanceof Error ? error.message : "unknown",
        );
      return sendError(
        res,
        503,
        "FACILITIES_UNAVAILABLE",
        "Nearby facilities could not be loaded.",
      );
    }
  });

  return router;
}

export default createNeighbourhoodRouter();
