import { useMemo, useState } from "react";
import {
  allowedSlotCounts,
  instantFor,
  parseClock,
  validCheckOuts,
  type DateKey,
} from "./calendar-math";
import { useDaySlots } from "./use-day-slots";
import type { useListingCalendar } from "./use-listing-calendar";

/** What the guest has picked on the calendar (dates for stays, a day and time otherwise) and the period it means. */
export function useBookingSelection(
  listingId: string,
  calendar: ReturnType<typeof useListingCalendar>,
) {
  const { meta } = calendar;
  const [start, setStart] = useState<DateKey | null>(null);
  const [end, setEnd] = useState<DateKey | null>(null);
  const [day, setDay] = useState<DateKey | null>(null);
  const [slotStart, setSlotStart] = useState<string | null>(null);
  const [slotCount, setSlotCount] = useState(1);

  const slots = useDaySlots(listingId, meta?.mode === "SLOTS" ? day : null);
  const slotList = useMemo(() => slots.data?.slots ?? [], [slots.data]);
  const slotIndex = slotStart ? slotList.findIndex((slot) => slot.startAt === slotStart) : -1;
  const counts =
    meta && slotIndex >= 0
      ? allowedSlotCounts(
          slotList,
          slotIndex,
          meta.slotMinutes ?? 60,
          !!meta.fixedSession,
          meta.minUnits,
          meta.maxUnits,
        )
      : [];
  const activeCount = counts.includes(slotCount) ? slotCount : (counts[0] ?? 1);

  const stays = meta?.mode === "STAYS";
  const validEnds = useMemo(
    () =>
      stays && start && !end
        ? validCheckOuts(start, calendar.days, meta?.minUnits ?? null, meta?.maxUnits ?? null)
        : new Set<DateKey>(),
    [stays, start, end, calendar.days, meta],
  );

  const period = useMemo(() => {
    if (!meta) return null;
    if (stays) {
      const inMinutes = parseClock(meta.checkInTime ?? "");
      const outMinutes = parseClock(meta.checkOutTime ?? "");
      if (!start || !end || inMinutes === null || outMinutes === null) return null;
      return {
        startAt: instantFor(start, inMinutes).toISOString(),
        endAt: instantFor(end, outMinutes).toISOString(),
      };
    }
    if (slotIndex < 0 || !counts.length) return null;
    return {
      startAt: slotList[slotIndex].startAt,
      endAt: slotList[slotIndex + activeCount - 1].endAt,
    };
  }, [meta, stays, start, end, slotIndex, counts.length, slotList, activeCount]);

  function isSelectable(date: DateKey) {
    const status = calendar.days[date]?.status;
    if (!stays) return status === "AVAILABLE" || status === "LIMITED";
    if (start && !end) return date <= start ? status === "AVAILABLE" : validEnds.has(date);
    return status === "AVAILABLE";
  }

  function selectDate(date: DateKey) {
    if (!stays) {
      setDay(date);
      setSlotStart(null);
      setSlotCount(1);
      return;
    }
    // A first click, a new range, or a click before the check-in all start again from this date.
    if (!start || end || date <= start) {
      setStart(date);
      setEnd(null);
      return;
    }
    setEnd(date);
  }

  function selectSlot(value: string) {
    setSlotStart(value);
    setSlotCount(1);
  }

  function clear() {
    setStart(null);
    setEnd(null);
    setDay(null);
    setSlotStart(null);
    setSlotCount(1);
  }

  return {
    stays,
    start,
    end,
    day,
    slots,
    slotList,
    slotStart,
    counts,
    activeCount,
    setSlotCount,
    period,
    isSelectable,
    selectDate,
    selectSlot,
    clear,
  };
}

export type BookingPeriod = NonNullable<ReturnType<typeof useBookingSelection>["period"]>;
