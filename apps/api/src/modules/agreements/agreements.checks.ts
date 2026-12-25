import { depositAmount } from "./agreements.compare";
import type { Severity, Term } from "./agreements.result";
import { THRESHOLDS } from "./agreements.thresholds";

export type RuleCheck = {
  id: "depositHigh" | "advanceHigh" | "noticeShort" | "lockInLong";
  severity: Severity;
  params: Record<string, number>;
};

/** Rent & Nest rule-of-thumb checks from the extracted numbers. General guidance only, never a legal claim. */
export function runChecks(terms: Term[]): RuleCheck[] {
  const checks: RuleCheck[] = [];
  const rent = terms.find((term) => term.key === "monthlyRent");
  const rentAmount = rent?.unit === "BDT" ? rent.numericValue : undefined;
  const find = (key: Term["key"]) => terms.find((term) => term.key === key);

  const deposit = depositAmount(terms);
  if (deposit !== null && rentAmount) {
    const months = Math.round((deposit / rentAmount) * 10) / 10;
    if (months > THRESHOLDS.depositMonthsHigh)
      checks.push({
        id: "depositHigh",
        severity: "MEDIUM",
        params: { months, limit: THRESHOLDS.depositMonthsHigh },
      });
  }
  const advance = find("advanceRent");
  if (advance?.numericValue !== undefined) {
    const months =
      advance.unit === "months"
        ? advance.numericValue
        : advance.unit === "BDT" && rentAmount
          ? Math.round((advance.numericValue / rentAmount) * 10) / 10
          : null;
    if (months !== null && months > THRESHOLDS.advanceMonthsHigh)
      checks.push({
        id: "advanceHigh",
        severity: "MEDIUM",
        params: { months, limit: THRESHOLDS.advanceMonthsHigh },
      });
  }
  const notice = find("noticePeriodDays");
  if (
    notice?.numericValue !== undefined &&
    notice.unit === "days" &&
    notice.numericValue < THRESHOLDS.noticeDaysShort
  )
    checks.push({
      id: "noticeShort",
      severity: "LOW",
      params: { days: notice.numericValue, limit: THRESHOLDS.noticeDaysShort },
    });
  const lock = find("lockIn");
  if (
    lock?.numericValue !== undefined &&
    lock.unit === "months" &&
    lock.numericValue > THRESHOLDS.lockInMonthsLong
  )
    checks.push({
      id: "lockInLong",
      severity: "LOW",
      params: { months: lock.numericValue, limit: THRESHOLDS.lockInMonthsLong },
    });
  return checks;
}
