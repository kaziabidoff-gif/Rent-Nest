import express from "express";
import cors from "cors";
import helmet from "helmet";
import { clerkMiddleware } from "@clerk/express";
import { prisma } from "./db";
import authRoutes from "./auth/routes";
import listingRoutes from "./listings/routes";
import bookingRoutes, { availabilityRouter } from "./bookings/routes";
import reviewRoutes, { publicReviewRouter } from "./reviews/routes";
import matchingRoutes from "./matching/routes";
import adminRoutes from "./admin/routes";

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
app.use("/api/v1/matching", matchingRoutes);
app.use("/api/v1/listings", availabilityRouter);
app.use("/api/v1/bookings", bookingRoutes);
app.use("/api/v1", publicReviewRouter);
app.use("/api/v1/reviews", reviewRoutes);
app.use("/api/v1/admin", adminRoutes);

export default app;
