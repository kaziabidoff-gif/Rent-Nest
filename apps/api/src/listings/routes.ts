import { Router } from "express";
import type { Response } from "express";
import { ListingType } from "@prisma/client";
import type { PropertyType } from "@prisma/client";
import { requireClerkSession } from "../auth/middleware";
import type { AuthenticatedRequest } from "../auth/types";
import { AuthServiceError } from "../auth/user-service";
import {
  ListingServiceError,
  createLongTermListing,
  getProviderListings,
  getPublishedListingById,
  listPublishedListings,
  updateLongTermListing,
} from "./service";
import type { PublicListingFilters } from "./service";
import { ALLOWED_PROPERTY_TYPES, validateLongTermListingInput } from "./validation";

const router = Router();

const INT32_MAX = 2147483647;

type FilterResult = { ok: true; filters: PublicListingFilters } | { ok: false; errors: Array<{ field: string; message: string }> };

// Express gives query values as string | string[] | object. We only accept a single string.
function readQueryString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

// Reads the optional public filters. q, city and type stay lenient (same as before);
// propertyType, minPrice, maxPrice and bedrooms must be valid if they are sent.
function parseListingFilters(query: Record<string, unknown>): FilterResult {
  const errors: Array<{ field: string; message: string }> = [];
  const filters: PublicListingFilters = {};

  const q = readQueryString(query.q);
  if (q) filters.q = q;

  const city = readQueryString(query.city);
  if (city) filters.city = city;

  if (query.type === ListingType.LONG_TERM || query.type === ListingType.SHORT_TERM) {
    filters.type = query.type;
  }

  if (query.propertyType !== undefined) {
    const propertyType = readQueryString(query.propertyType);
    if (propertyType && (ALLOWED_PROPERTY_TYPES as readonly string[]).includes(propertyType)) {
      filters.propertyType = propertyType as PropertyType;
    } else {
      errors.push({ field: "propertyType", message: `propertyType must be one of: ${ALLOWED_PROPERTY_TYPES.join(", ")}.` });
    }
  }

  for (const field of ["minPrice", "maxPrice"] as const) {
    if (query[field] === undefined) continue;
    const value = readQueryString(query[field]);
    // Same limit as the price column: up to 10 digits before the dot and 2 after.
    const match = value ? /^(\d+)(\.\d{1,2})?$/.exec(value) : null;
    if (value && match && match[1].length <= 10) {
      filters[field] = value;
    } else {
      errors.push({ field, message: `${field} must be a valid amount with at most 2 decimal places.` });
    }
  }

  if (query.bedrooms !== undefined) {
    const value = readQueryString(query.bedrooms);
    const bedrooms = value && /^\d+$/.test(value) ? Number(value) : NaN;
    if (Number.isInteger(bedrooms) && bedrooms <= INT32_MAX) {
      filters.bedrooms = bedrooms;
    } else {
      errors.push({ field: "bedrooms", message: "bedrooms must be a whole number, 0 or more." });
    }
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, filters };
}

function sendError(res: Response, error: unknown) {
  if (error instanceof ListingServiceError || error instanceof AuthServiceError) {
    return res.status(error.statusCode).json({ success: false, error: { code: error.code, message: error.message } });
  }
  return res.status(500).json({ success: false, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } });
}

function sendValidationError(res: Response, details: unknown) {
  return res.status(400).json({
    success: false,
    error: { code: "VALIDATION_ERROR", message: "The request contains invalid data.", details },
  });
}

// ROUTE ORDER MATTERS: "/me" must stay above "/:id", otherwise Express reads "me" as an id.

// Public: browse published listings.
router.get("/", async (req, res) => {
  const parsed = parseListingFilters(req.query);
  if (!parsed.ok) return sendValidationError(res, parsed.errors);

  try {
    const listings = await listPublishedListings(parsed.filters);
    return res.json({ success: true, data: listings });
  } catch {
    return res.status(503).json({ success: false, error: { code: "LISTINGS_UNAVAILABLE", message: "Listings are temporarily unavailable." } });
  }
});

// Provider: my own (non-archived) long-term listings.
router.get("/me", requireClerkSession, async (_req: AuthenticatedRequest, res) => {
  try {
    const listings = await getProviderListings(res.locals.clerkUserId as string);
    return res.status(200).json({ success: true, data: listings });
  } catch (error) {
    return sendError(res, error);
  }
});

// Public: one published listing.
router.get("/:id", async (req, res) => {
  try {
    const id = typeof req.params.id === "string" ? req.params.id : "";
    const listing = await getPublishedListingById(id);
    if (!listing) return res.status(404).json({ success: false, error: { code: "LISTING_NOT_FOUND", message: "Listing not found." } });
    return res.json({ success: true, data: listing });
  } catch {
    return res.status(404).json({ success: false, error: { code: "LISTING_NOT_FOUND", message: "Listing not found." } });
  }
});

// Provider: create a long-term listing (saved as DRAFT).
router.post("/", requireClerkSession, async (req: AuthenticatedRequest, res) => {
  const result = validateLongTermListingInput(req.body);
  if (!result.ok) return sendValidationError(res, result.errors);

  try {
    const listing = await createLongTermListing(res.locals.clerkUserId as string, result.data);
    return res.status(201).json({ success: true, data: listing });
  } catch (error) {
    return sendError(res, error);
  }
});

// Provider: update my own listing. All required fields must be sent again (full update).
router.patch("/:id", requireClerkSession, async (req: AuthenticatedRequest, res) => {
  const result = validateLongTermListingInput(req.body);
  if (!result.ok) return sendValidationError(res, result.errors);

  try {
    const id = typeof req.params.id === "string" ? req.params.id : "";
    const listing = await updateLongTermListing(res.locals.clerkUserId as string, id, result.data);
    return res.status(200).json({ success: true, data: listing });
  } catch (error) {
    return sendError(res, error);
  }
});

export default router;