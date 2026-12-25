"use client";

import { useEffect, useState } from "react";
import { availabilityApi } from "../availability/availability.api";
import { monthOf, todayKey, type DateKey, type Slot } from "../availability/calendar-math";

export type NextTime = Slot & { date: DateKey };

const DAYS_TO_READ = 3;
const TIMES_SHOWN = 3;

/** The first few times an experience can still be booked. An empty list while loading or on failure. */
export function useNextTimes(listingId: string, enabled: boolean): NextTime[] {
  const [times, setTimes] = useState<NextTime[]>([]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void (async () => {
      const month = monthOf(todayKey());
      const calendar = await availabilityApi.calendar(listingId, month, 2, controller.signal);
      const open = calendar.days
        .filter((day) => day.status === "AVAILABLE" || day.status === "LIMITED")
        .slice(0, DAYS_TO_READ);
      const found = await Promise.all(
        open.map((day) => availabilityApi.slots(listingId, day.date, controller.signal)),
      );
      const free = found.flatMap((day) =>
        day.slots
          .filter((slot) => slot.status === "AVAILABLE")
          .map((slot) => ({ ...slot, date: day.date })),
      );
      setTimes(free.slice(0, TIMES_SHOWN));
    })().catch(() => {
      // The booking card shows the calendar and its own error, so this row is simply left out.
    });
    return () => controller.abort();
  }, [listingId, enabled]);

  return times;
}
