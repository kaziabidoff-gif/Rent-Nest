import { ListingStatus, ListingType, Prisma } from "@prisma/client";
import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { ListingServiceError } from "../../core/errors";
import { requireProvider } from "../listings/listings.provider";
import {
  calculatePriceCoachAnalysis,
  generatePriceCoachInsight,
  PRICE_COACH_MAX_COMPARABLES,
  validatePriceCoachRequest,
} from "./price-coach.service";

export function createPriceCoachAdviceService(database: PrismaClient = prisma) {
  return {
    async generatePriceCoachAdvice(clerkUserId: string, body: unknown) {
      const provider = await requireProvider(database, clerkUserId);
      const result = validatePriceCoachRequest(body);
      if (!result.data)
        throw new ListingServiceError(
          400,
          "VALIDATION_ERROR",
          "Please provide valid listing details for price guidance.",
          result.errors,
        );
      const input = result.data;
      const where: Prisma.ListingWhereInput = {
        providerId: { not: provider.id },
        status: ListingStatus.PUBLISHED,
        archivedAt: null,
        listingType:
          input.listingType === ListingType.LONG_TERM
            ? ListingType.LONG_TERM
            : ListingType.SHORT_TERM,
        currency: "BDT",
        city: { equals: input.city, mode: "insensitive" },
        ...(input.listingType === ListingType.LONG_TERM
          ? { propertyType: input.propertyType }
          : {
              shortTermDetails: {
                is: {
                  category: input.category,
                  pricingUnit: input.pricingUnit,
                  durationUnit: input.durationUnit,
                  ...(input.sessionDurationMinutes !== undefined
                    ? { sessionDurationMinutes: input.sessionDurationMinutes }
                    : {}),
                },
              },
            }),
      };
      const comparables = await database.listing.findMany({
        where,
        select: {
          price: true,
          area: true,
          longTermDetails: { select: { bedrooms: true, floorAreaSqft: true } },
          shortTermDetails: { select: { capacity: true } },
        },
        orderBy: { publishedAt: "desc" },
        take: PRICE_COACH_MAX_COMPARABLES,
      });
      const analysis = calculatePriceCoachAnalysis(input, comparables);
      const unit =
        input.listingType === ListingType.LONG_TERM ? "month" : input.pricingUnit.toLowerCase();
      if (!analysis.sufficientData) return { ...analysis, unit, insight: null };
      return { ...analysis, unit, insight: await generatePriceCoachInsight(input, analysis) };
    },
  };
}
