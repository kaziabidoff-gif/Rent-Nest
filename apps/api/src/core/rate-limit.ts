import type { NextFunction, Request, Response } from "express";

/**
 * Fixed-window, per-IP rate limiter kept in process memory.
 * Suitable for a single API instance; move to a shared store if the API is scaled horizontally.
 * Behind a reverse proxy, configure Express `trust proxy` so `req.ip` is the client address.
 */
export function rateLimit({
  windowMs,
  max,
  maxTrackedClients = 10_000,
}: {
  windowMs: number;
  max: number;
  maxTrackedClients?: number;
}) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip ?? "unknown";
    let entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      if (!entry && hits.size >= maxTrackedClients) {
        for (const [trackedKey, trackedEntry] of hits)
          if (trackedEntry.resetAt <= now) hits.delete(trackedKey);
        if (hits.size >= maxTrackedClients) hits.delete(hits.keys().next().value as string);
      }
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;
    if (entry.count > max) {
      res.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many requests. Please try again shortly." },
      });
    }
    return next();
  };
}
