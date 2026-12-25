import { Router } from "express";
import { requireBookingUser, type BookingUser } from "../bookings/auth";
import { sendError } from "../bookings/http";
import { getEarnings, withdraw } from "./service";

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
