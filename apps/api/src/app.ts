import "dotenv/config";

import express from "express";
import cors, { type CorsOptions } from "cors";
import helmet from "helmet";
import { clerkMiddleware } from "@clerk/express";
import { prisma } from "./db";
import authRoutes from "./auth/routes";
import listingRoutes from "./listings/routes";

const app = express();

const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Allow requests without an Origin header (e.g. curl/server-to-server).
    if (!origin || allowedOrigins.has(origin)) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(helmet());

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

app.use(express.json({ limit: "1mb" }));
app.use(clerkMiddleware());

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "rent-nest-api",
  });
});

app.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      status: "ready",
      database: "connected",
    });
  } catch {
    res.status(503).json({
      status: "not_ready",
      database: "disconnected",
    });
  }
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/listings", listingRoutes);

const locationCache = new Map<string, { expiresAt: number; data: unknown }>();
app.get("/api/v1/locations/search", async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (query.length < 2 || query.length > 120) return res.status(400).json({ success: false, error: { code: "INVALID_QUERY", message: "Enter a location to search." } });
  const key = query.toLowerCase();
  const cached = locationCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return res.json({ success: true, data: cached.data });
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(query)}`, { headers: { "User-Agent": process.env.GEOCODING_USER_AGENT ?? "RentAndNest/1.0" } });
    if (!response.ok) throw new Error("upstream");
    const raw = await response.json() as Array<{ place_id: number; display_name: string; type: string; lat: string; lon: string; boundingbox?: string[] }>;
    const data = raw.map((item) => ({ id: String(item.place_id), label: item.display_name, type: item.type, latitude: Number(item.lat), longitude: Number(item.lon), boundingBox: item.boundingbox ?? null })).filter((item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude));
    locationCache.set(key, { expiresAt: Date.now() + 86_400_000, data });
    return res.json({ success: true, data });
  } catch { return res.status(503).json({ success: false, error: { code: "GEOCODING_UNAVAILABLE", message: "Location search is temporarily unavailable." } }); }
});

app.get("/api/v1/map/facilities", async (req, res) => {
  const north = Number(req.query.north), south = Number(req.query.south), east = Number(req.query.east), west = Number(req.query.west);
  if (![north, south, east, west].every(Number.isFinite) || north <= south || north - south > 1 || east - west > 1) return res.status(400).json({ success: false, error: { code: "INVALID_BOUNDS", message: "Facility bounds are invalid or too large." } });
  const categories = typeof req.query.categories === "string" ? req.query.categories.split(",").filter(Boolean) : [];
  const cacheKey = `${north.toFixed(3)}:${south.toFixed(3)}:${east.toFixed(3)}:${west.toFixed(3)}:${categories.sort().join(",")}`;
  const cached = locationCache.get(`facility:${cacheKey}`);
  if (cached && cached.expiresAt > Date.now()) return res.json({ success: true, data: cached.data });
  const tags: Record<string, string> = { healthcare: '"amenity"~"hospital|clinic|pharmacy"', education: '"amenity"~"school|college|university"', transport: '"highway"="bus_stop"', shopping: '"shop"~"supermarket|mall|market"', food: '"amenity"~"restaurant|cafe"', recreation: '"leisure"~"park|playground|fitness_centre"', finance: '"amenity"~"bank|atm"' };
  const selected = categories.filter((category) => tags[category]);
  if (!selected.length) return res.json({ success: true, data: { items: [], attribution: "© OpenStreetMap contributors" } });
  const clauses = selected.map((category) => `node[${tags[category]}](${south},${west},${north},${east});`).join("");
  try {
    const response = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: `[out:json][timeout:15];(${clauses});out body;`, headers: { "Content-Type": "text/plain" }, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error("upstream");
    const raw = await response.json() as { elements?: Array<{ id: number; lat: number; lon: number; tags?: Record<string, string> }> };
    const items = (raw.elements ?? []).slice(0, 300).map((item) => ({ id: String(item.id), source: "openstreetmap", sourceId: String(item.id), name: item.tags?.name ?? "Unnamed facility", category: "facility", latitude: item.lat, longitude: item.lon, address: item.tags?.["addr:street"] ?? null }));
    const data = { items, attribution: "© OpenStreetMap contributors" }; locationCache.set(`facility:${cacheKey}`, { expiresAt: Date.now() + 604_800_000, data }); return res.json({ success: true, data });
  } catch { return res.status(503).json({ success: false, error: { code: "FACILITIES_UNAVAILABLE", message: "Nearby facilities could not be loaded." } }); }
});

export default app;
