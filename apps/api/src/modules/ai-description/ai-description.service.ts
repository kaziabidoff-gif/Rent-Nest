import type { PrismaClient } from "@prisma/client";
import { prisma } from "../../core/db";
import { ListingServiceError } from "../../core/errors";
import { requireProvider } from "../listings/listings.provider";
import { generateListingDescription, validateDescriptionRequest } from "./ai-description.generator";

export function createAiDescriptionService(database: PrismaClient = prisma) {
  return {
    /** Drafts a listing description with Gemini for the provider to review; nothing is saved. */
    async generateListingDescription(clerkUserId: string, body: unknown) {
      await requireProvider(database, clerkUserId);
      const result = validateDescriptionRequest(body);
      if (!result.data)
        throw new ListingServiceError(
          400,
          "VALIDATION_ERROR",
          "Please add the listing details needed to write a description.",
          result.errors,
        );
      return { description: await generateListingDescription(result.data) };
    },
  };
}
