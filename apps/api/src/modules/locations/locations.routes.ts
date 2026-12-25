import { Router, type Response } from "express";
import { rateLimit } from "../../core/rate-limit";
import { searchLocations, UpstreamUnavailableError } from "./locations.service";

const router = Router();

function sendError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ success: false, error: { code, message } });
}

router.get("/locations/search", rateLimit({ windowMs: 60_000, max: 30 }), async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (query.length < 2 || query.length > 120)
    return sendError(res, 400, "INVALID_QUERY", "Enter a location to search.");

  try {
    return res.json({ success: true, data: await searchLocations(query) });
  } catch (error) {
    if (!(error instanceof UpstreamUnavailableError))
      console.error("[GET /locations/search] Unexpected error:", error);
    return sendError(
      res,
      503,
      "GEOCODING_UNAVAILABLE",
      "Location search is temporarily unavailable.",
    );
  }
});

export default router;
