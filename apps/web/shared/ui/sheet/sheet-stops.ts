/** The three resting places of a pull-up panel, from most of it showing to least. */
export type SheetStop = "full" | "half" | "peek";
export const SHEET_STOPS: SheetStop[] = ["full", "half", "peek"];

/** How far from the top of its area the panel rests, in pixels. */
export function stopOffsets(areaHeight: number, peekHeight: number): Record<SheetStop, number> {
  const full = 84;
  const peek = Math.max(full, areaHeight - peekHeight);
  const half = Math.min(peek, Math.max(full, Math.round(areaHeight * 0.485)));
  return { full, half, peek };
}

export function nearestStop(offset: number, offsets: Record<SheetStop, number>): SheetStop {
  return SHEET_STOPS.reduce((best, stop) =>
    Math.abs(offsets[stop] - offset) < Math.abs(offsets[best] - offset) ? stop : best,
  );
}

/** The next stop up (-1) or down (1), staying within the ends. */
export function stepStop(stop: SheetStop, direction: -1 | 1): SheetStop {
  const next = SHEET_STOPS.indexOf(stop) + direction;
  return SHEET_STOPS[Math.min(SHEET_STOPS.length - 1, Math.max(0, next))];
}
