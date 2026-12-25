import express, { Router } from "express";
import { prisma } from "../../core/db";
import { rateLimit } from "../../core/rate-limit";
import { requireBookingUser } from "../auth/auth.require-user";
import type { BookingUser } from "../auth/auth.require-user";
import { sendAgreementError } from "./agreements.errors";
import { createAgreementService } from "./agreements.service";
import { MAX_BODY_BYTES } from "./agreements.validation";

type Service = { analyze(userId: string, body: unknown): Promise<unknown> };

export function createAgreementsRouter({
  service = createAgreementService({ db: prisma }),
  authenticate = requireBookingUser,
  perMinute = 5,
}: { service?: Service; authenticate?: express.RequestHandler; perMinute?: number } = {}) {
  const router = Router();
  const limiter = rateLimit({ windowMs: 60_000, max: perMinute });
  router.post(
    "/analyze",
    limiter,
    authenticate,
    express.json({ limit: MAX_BODY_BYTES }),
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      try {
        const user = res.locals.bookingUser as BookingUser;
        return res.json({ success: true, data: await service.analyze(user.id, req.body) });
      } catch (error) {
        return sendAgreementError(res, error);
      }
    },
  );
  return router;
}

export default createAgreementsRouter();
