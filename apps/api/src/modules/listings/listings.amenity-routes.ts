import { Router } from "express";
import { prisma } from "../../core/db";

/** Mounted at /api/v1/amenities. Public read-only facility catalogue used by listing forms. */
const router = Router();

router.get("/", async (_req, res) => {
  try {
    const amenities = await prisma.amenity.findMany({
      select: { id: true, name: true, icon: true },
      orderBy: { name: "asc" },
    });
    return res.status(200).json({ success: true, data: amenities });
  } catch {
    return res.status(503).json({
      success: false,
      error: {
        code: "AMENITIES_UNAVAILABLE",
        message: "Facilities are temporarily unavailable.",
      },
    });
  }
});

export default router;
