import "dotenv/config";

import express, { type ErrorRequestHandler } from "express";
import cors, { type CorsOptions } from "cors";
import helmet from "helmet";
import { clerkMiddleware } from "@clerk/express";
import { prisma } from "./core/db";
import { moduleRoutes } from "./modules";
import aiChatbotRoutes from "./ai-chatbot/ai-chatbot.routes";
import feature4NotificationsRoutes from "./feature4-notifications-reminders/feature4-notifications.routes";

const app = express();

// Set TRUST_PROXY (e.g. "1") when running behind a reverse proxy so rate limiting sees client IPs.
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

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
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
};

app.use(helmet());

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

// The agreement analyzer accepts large (base64 file) bodies and sets its own parser limit on its route.
const defaultJson = express.json({ limit: "1mb" });
app.use((req, res, next) => (req.path.startsWith("/api/v1/agreements") ? next() : defaultJson(req, res, next)));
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

for (const [path, router] of moduleRoutes) app.use(path, router);
app.use("/api/chat", aiChatbotRoutes);
app.use("/api", feature4NotificationsRoutes);

// Unknown routes get the same JSON error envelope as every other response, not Express's HTML page.
app.use((_req, res) => {
  res.status(404).json({ success: false, error: { code: "ROUTE_NOT_FOUND", message: "This API route does not exist." } });
});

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
