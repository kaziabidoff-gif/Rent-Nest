import { Router } from "express";
import { requireBookingUser, type BookingUser } from "../auth/auth.require-user";
import { sendError } from "../bookings/bookings.http";
import { getEarnings, withdraw } from "./earnings.service";

const router = Router();
router.use(requireBookingUser);
router.get("/", async (_req, res) => {
  try {
    return res.json({
      success: true,
      data: await getEarnings(res.locals.bookingUser as BookingUser),
    });
  } catch (error) {
    return sendError(res, error);
  }
});
router.post("/withdrawals", async (_req, res) => {
  try {
    return res
      .status(201)
      .json({ success: true, data: await withdraw(res.locals.bookingUser as BookingUser) });
  } catch (error) {
    return sendError(res, error);
  }
});
export default router;
