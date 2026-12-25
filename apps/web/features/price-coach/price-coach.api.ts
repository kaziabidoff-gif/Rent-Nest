import { apiRequest, jsonBody } from "@/shared/api/client";
import {
  type ShortTermCategory,
  type PricingUnit,
  type DurationUnit,
} from "../listings/listings.types";

export type PriceCoachRequest =
  | {
      listingType: "LONG_TERM";
      propertyType: string;
      city: string;
      area?: string;
      currentPrice?: number;
      bedrooms?: number;
      floorAreaSqft?: number;
    }
  | {
      listingType: "SHORT_TERM";
      city: string;
      area?: string;
      currentPrice?: number;
      category: ShortTermCategory;
      pricingUnit: PricingUnit;
      durationUnit: DurationUnit;
      sessionDurationMinutes?: number;
      capacity?: number;
    };

type PriceCoachResultBase = {
  comparableCount: number;
  locationScope: "AREA" | "CITY";
  basis: string[];
  unit: string;
};

export type PriceCoachResult =
  | (PriceCoachResultBase & {
      sufficientData: false;
      lowerTypicalPrice: null;
      medianPrice: null;
      upperTypicalPrice: null;
      currentPriceDeltaPercent: null;
      insight: null;
    })
  | (PriceCoachResultBase & {
      sufficientData: true;
      lowerTypicalPrice: number;
      medianPrice: number;
      upperTypicalPrice: number;
      currentPriceDeltaPercent: number | null;
      insight: string;
    });

export function getPriceCoachAdvice(
  token: string,
  input: PriceCoachRequest,
): Promise<PriceCoachResult> {
  return apiRequest<PriceCoachResult>("/api/v1/listings/price-coach", token, {
    method: "POST",
    body: jsonBody(input),
  });
}
