import { UserRole } from "@prisma/client";
import { Router, urlencoded, type Request } from "express";
import { rateLimit } from "../../core/rate-limit";
import { isUuid } from "../../core/uuid";
import {
  requireBookingRole,
  requireBookingUser,
  type BookingUser,
} from "../auth/auth.require-user";
import { sendError } from "../bookings/bookings.http";
import { BookingError } from "../bookings/bookings.service";
import { simulatedPaymentsOn } from "../experiences/experiences.session-service";
import { gatewayConfig, GatewayError, webUrl } from "./payments.gateway";
import {
  findCheckoutId,
  getCheckout,
  handleGatewayHint,
  startCheckout,
  type GatewayHint,
} from "./payments.service";

export const checkoutRouter = Router();
checkoutRouter.use(requireBookingUser, requireBookingRole(UserRole.CUSTOMER));
checkoutRouter.post("/", async (req, res) => {
  try {
    const ids: unknown = req.body?.bookingIds;
    if (
      !Array.isArray(ids) ||
      !ids.every((id): id is string => typeof id === "string" && isUuid(id))
    )
      throw new BookingError(400, "VALIDATION_ERROR", "bookingIds must be a list of booking IDs.");
    return res.status(201).json({
      success: true,
      data: await startCheckout(res.locals.bookingUser as BookingUser, ids),
    });
  } catch (error) {
    return sendError(res, error);
  }
});
checkoutRouter.get("/:id", async (req, res) => {
  try {
    if (!isUuid(req.params.id))
      throw new BookingError(400, "VALIDATION_ERROR", "A valid ID is required.");
    return res.json({
      success: true,
      data: await getCheckout(res.locals.bookingUser as BookingUser, req.params.id),
    });
  } catch (error) {
    return sendError(res, error);
  }
});

export const paymentRouter = Router();
/** Which ways of confirming a booking this server offers. */
paymentRouter.get("/options", (_req, res) => {
  res.json({
    success: true,
    data: { gateway: gatewayConfig() !== null, simulated: simulatedPaymentsOn() },
  });
});

// SSLCommerz posts forms to both addresses below, without signing in. They only make us ask the gateway what is true.
const fromGateway = [
  rateLimit({ windowMs: 60_000, max: 120 }),
  urlencoded({ extended: false, limit: "50kb" }),
];
function readHint(req: Request): GatewayHint | null {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const field = (name: string, max: number) => {
    const value = body[name];
    return typeof value === "string" && value.length > 0 && value.length <= max ? value : undefined;
  };
  const transactionId = field("tran_id", 30);
  return transactionId
    ? { transactionId, validationId: field("val_id", 100), status: field("status", 30) }
    : null;
}

paymentRouter.post("/sslcommerz/ipn", ...fromGateway, async (req, res) => {
  const hint = readHint(req);
  if (!hint)
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "tran_id is required." },
    });
  try {
    if (!(await handleGatewayHint(hint)))
      return res.status(404).json({
        success: false,
        error: { code: "CHECKOUT_NOT_FOUND", message: "Payment not found." },
      });
    return res.json({ success: true });
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("[payments]", error.message);
      return res.status(502).json({
        success: false,
        error: {
          code: "PAYMENT_GATEWAY_UNAVAILABLE",
          message: "The payment could not be checked.",
        },
      });
    }
    return sendError(res, error);
  }
});

/** The guest's browser comes back here and is sent on to the result page, whatever happened. */
paymentRouter.post("/sslcommerz/return", ...fromGateway, async (req, res) => {
  const hint = readHint(req);
  let checkoutId: string | null = null;
  try {
    if (hint) checkoutId = await handleGatewayHint(hint);
  } catch (error) {
    console.error("[payments] Return failed", error instanceof Error ? error.message : error);
  }
  if (!checkoutId && hint) checkoutId = await findCheckoutId(hint.transactionId);
  return res.redirect(
    303,
    checkoutId ? `${webUrl()}/checkout/${checkoutId}` : `${webUrl()}/dashboard/bookings`,
  );
});
