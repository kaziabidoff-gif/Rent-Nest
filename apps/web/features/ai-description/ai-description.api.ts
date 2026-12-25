import { apiRequest, jsonBody } from "@/shared/api/client";

export type DescriptionTone = "professional" | "family" | "student";

export type DescriptionLanguage = "en" | "bn";

/** Listing context sent to the AI description generator; blank fields are simply left out of the prompt. */
export type GenerateDescriptionPayload = {
  title?: string;
  propertyType?: string;
  city?: string;
  area?: string;
  streetAddress?: string;
  monthlyRent?: number;
  bedrooms?: number;
  bathrooms?: number;
  floorAreaSqFt?: number;
  floorNumber?: number;
  minimumLeaseMonths?: number;
  securityDeposit?: number;
  furnished?: boolean;
  availableFrom?: string;
  tone: DescriptionTone;
  outputLanguage: DescriptionLanguage;
  highlights?: string;
};

export function generateListingDescription(
  token: string,
  data: GenerateDescriptionPayload,
): Promise<{ description: string }> {
  return apiRequest<{ description: string }>("/api/v1/listings/generate-description", token, {
    method: "POST",
    body: jsonBody(data),
  });
}
