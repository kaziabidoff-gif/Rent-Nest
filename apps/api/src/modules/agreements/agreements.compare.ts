import type { Term } from "./agreements.result";

export type ListingFacts = {
  title: string;
  monthlyRent: number;
  securityDeposit: number | null;
  minimumLeaseMonths: number | null;
};
export type ComparisonRow = {
  field: "monthlyRent" | "securityDeposit" | "leaseMonths";
  listingValue: number;
  agreementValue: number | null;
  status: "MATCHES" | "DIFFERS" | "NOT_FOUND";
};

/** Resolves the agreed deposit to a money amount (a "2 months" deposit is converted using the agreed rent). */
export function depositAmount(terms: Term[]): number | null {
  const deposit = terms.find((term) => term.key === "securityDeposit");
  if (deposit?.numericValue === undefined) return null;
  if (deposit.unit === "BDT") return deposit.numericValue;
  if (deposit.unit === "months") {
    const rent = terms.find((term) => term.key === "monthlyRent");
    return rent?.numericValue !== undefined && rent.unit === "BDT"
      ? deposit.numericValue * rent.numericValue
      : null;
  }
  return null;
}

function money(terms: Term[], key: "monthlyRent") {
  const term = terms.find((item) => item.key === key);
  return term?.numericValue !== undefined && term.unit === "BDT" ? term.numericValue : null;
}

/** Deterministic comparison with the advertised listing; the model never decides "matches". */
export function compareWithListing(terms: Term[], listing: ListingFacts): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  const row = (
    field: ComparisonRow["field"],
    listingValue: number,
    agreementValue: number | null,
    ok: (agreed: number) => boolean,
  ) => {
    rows.push({
      field,
      listingValue,
      agreementValue,
      status: agreementValue === null ? "NOT_FOUND" : ok(agreementValue) ? "MATCHES" : "DIFFERS",
    });
  };
  row(
    "monthlyRent",
    listing.monthlyRent,
    money(terms, "monthlyRent"),
    (agreed) => agreed === listing.monthlyRent,
  );
  if (listing.securityDeposit !== null)
    row(
      "securityDeposit",
      listing.securityDeposit,
      depositAmount(terms),
      (agreed) => agreed === listing.securityDeposit,
    );
  if (listing.minimumLeaseMonths !== null) {
    const lease = terms.find((term) => term.key === "leaseMonths");
    const months = lease?.unit === "months" ? (lease.numericValue ?? null) : null;
    row(
      "leaseMonths",
      listing.minimumLeaseMonths,
      months,
      (agreed) => agreed >= (listing.minimumLeaseMonths as number),
    );
  }
  return rows;
}
