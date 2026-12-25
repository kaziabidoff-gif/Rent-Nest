/** Tunable limits for the availability engine. Per-listing overrides need a schema change and are a follow-up. */
export const MAX_ADVANCE_DAYS = 365;
export const DEFAULT_SLOT_MINUTES = 60;
/** Long-term property visits are one hour, matching `visits/service.ts`. */
export const VISIT_SLOT_MINUTES = 60;
export const MAX_WINDOWS_PER_DAY = 4;
export const MAX_BLOCK_DAYS = 366;
export const MAX_CALENDAR_SPAN_MONTHS = 3;
/** Stay defaults when a listing does not configure check-in / check-out times (minutes after midnight). */
export const DEFAULT_NIGHT_CHECK_IN = 14 * 60;
export const DEFAULT_NIGHT_CHECK_OUT = 12 * 60;
export const DEFAULT_DAY_CHECK_IN = 0;
export const DEFAULT_DAY_CHECK_OUT = 0;
