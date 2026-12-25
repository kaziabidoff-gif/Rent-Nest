import { formatMoney } from "../listings/listing-format";
import type { LongTermDetails } from "../listings/listings.types";

type Fact = { label: string; value: string };

const day = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });

/** What the owner told us about a home, in reading order. Anything left blank is left out. */
export function longTermFacts(details: LongTermDetails): Fact[] {
  const { bedrooms, bathrooms, floorAreaSqft, floorNumber, furnished } = details;
  const { availableFrom, minimumLeaseMonths, securityDeposit } = details;
  const facts: Array<[string, string | null]> = [
    ["Bedrooms", bedrooms === null ? null : String(bedrooms)],
    ["Bathrooms", bathrooms === null ? null : String(bathrooms)],
    ["Size", floorAreaSqft === null ? null : `${floorAreaSqft} sq ft`],
    ["Floor", floorNumber === null ? null : floorNumber === 0 ? "Ground" : String(floorNumber)],
    ["Furnished", furnished === null ? null : furnished ? "Yes" : "No"],
    ["Available from", availableFrom ? day(availableFrom) : null],
    [
      "Minimum lease",
      minimumLeaseMonths === null
        ? null
        : `${minimumLeaseMonths} ${minimumLeaseMonths === 1 ? "month" : "months"}`,
    ],
    ["Advance", securityDeposit === null ? null : formatMoney(securityDeposit)],
  ];
  return facts.flatMap(([label, value]) => (value === null ? [] : { label, value }));
}
