/**
 * Rule-of-thumb limits for the "Rent & Nest checks". These are general guidance, NOT legal requirements
 * (sources disagree on what Bangladeshi law demands), so they live in one file for the team to review.
 */
export const THRESHOLDS = {
  /** A deposit above this many months of rent is called out. */
  depositMonthsHigh: 3,
  /** Advance rent above this many months is called out. */
  advanceMonthsHigh: 3,
  /** A notice period shorter than this many days is called out. */
  noticeDaysShort: 30,
  /** A lock-in longer than this many months is called out. */
  lockInMonthsLong: 12,
} as const;
