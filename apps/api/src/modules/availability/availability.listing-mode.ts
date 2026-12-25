import type { DurationUnit } from "@prisma/client";
import {
  DEFAULT_DAY_CHECK_IN,
  DEFAULT_DAY_CHECK_OUT,
  DEFAULT_NIGHT_CHECK_IN,
  DEFAULT_NIGHT_CHECK_OUT,
  DEFAULT_SLOT_MINUTES,
  VISIT_SLOT_MINUTES,
} from "./availability.engine-config";
import { timeToMinutes } from "./availability.rules";

type ShortTerm = {
  durationUnit: DurationUnit;
  sessionDurationMinutes: number | null;
  checkInTime: Date | null;
  checkOutTime: Date | null;
  minimumDuration: number | null;
  maximumDuration: number | null;
};

export type ListingMode =
  | {
      mode: "SLOTS";
      slotMinutes: number;
      fixedSession: boolean;
      minUnits: number | null;
      maxUnits: number | null;
      unit: "HOUR";
    }
  | {
      mode: "STAYS";
      unit: "DAY" | "NIGHT";
      checkInMinutes: number;
      checkOutMinutes: number;
      minUnits: number | null;
      maxUnits: number | null;
    }
  | { mode: "VISITS"; slotMinutes: number; fixedSession: true };

/** How a listing is booked: hourly venues by time slot, day/night stays by date range, long-term homes by visit slot. */
export function modeForShortTerm(details: ShortTerm): ListingMode {
  if (details.durationUnit === "HOUR") {
    return {
      mode: "SLOTS",
      unit: "HOUR",
      slotMinutes: details.sessionDurationMinutes ?? DEFAULT_SLOT_MINUTES,
      fixedSession: details.sessionDurationMinutes !== null,
      minUnits: details.minimumDuration,
      maxUnits: details.maximumDuration,
    };
  }
  const night = details.durationUnit === "NIGHT";
  return {
    mode: "STAYS",
    unit: night ? "NIGHT" : "DAY",
    checkInMinutes: details.checkInTime
      ? timeToMinutes(details.checkInTime)
      : night
        ? DEFAULT_NIGHT_CHECK_IN
        : DEFAULT_DAY_CHECK_IN,
    checkOutMinutes: details.checkOutTime
      ? timeToMinutes(details.checkOutTime)
      : night
        ? DEFAULT_NIGHT_CHECK_OUT
        : DEFAULT_DAY_CHECK_OUT,
    minUnits: details.minimumDuration,
    maxUnits: details.maximumDuration,
  };
}

/** An experience runs in fixed sessions that repeat inside the host's weekly hours. */
export function modeForExperience(details: { durationMinutes: number }): ListingMode {
  return {
    mode: "SLOTS",
    unit: "HOUR",
    slotMinutes: details.durationMinutes,
    fixedSession: true,
    minUnits: null,
    maxUnits: null,
  };
}

export const visitMode: ListingMode = {
  mode: "VISITS",
  slotMinutes: VISIT_SLOT_MINUTES,
  fixedSession: true,
};
