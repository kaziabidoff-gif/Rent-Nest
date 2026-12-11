import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import { clerkMiddleware } from "@clerk/express";
import { prisma } from "./db";
import authRoutes from "./auth/routes";
import listingRoutes from "./listings/routes";
import providerListingRoutes from "./listings/provider-routes";
import amenityRoutes from "./listings/amenity-routes";

const app = express();

const allowedOrigins = process.env.CORS_ORIGINS
  ?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(helmet());

app.use(
  cors({
    origin: allowedOrigins?.length ? allowedOrigins : false,
    credentials: true,
  }),
);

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
app.use("/api/v1/provider/listings", providerListingRoutes);
app.use("/api/v1/amenities", amenityRoutes);

// Returns JSON (not Express's default HTML page) for malformed bodies and unhandled errors.
const jsonErrorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const status = typeof error?.status === "number" ? error.status : 500;
  if (error?.type === "entity.parse.failed") {
    res.status(400).json({ success: false, error: { code: "INVALID_JSON", message: "The request body is not valid JSON." } });
    return;
  }
  if (error?.type === "entity.too.large") {
    res.status(413).json({ success: false, error: { code: "PAYLOAD_TOO_LARGE", message: "The request body is too large." } });
    return;
  }
  if (status >= 500) console.error("[api] Unhandled error", error);
  res.status(status >= 400 && status < 600 ? status : 500).json({
    success: false,
    error: { code: status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST", message: status >= 500 ? "An unexpected error occurred." : "The request could not be processed." },
  });
};

app.use(jsonErrorHandler);

export default app;
