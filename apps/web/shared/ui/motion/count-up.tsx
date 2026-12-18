"use client";

import { useEffect, useState } from "react";

const easeOut = (x: number) => 1 - (1 - x) ** 3;

/** Counts a whole number up from 0 once when it first appears (ease-out, 700 ms). Reduced-motion users see the final value at once. */
export function CountUp({ value, duration = 700 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!Number.isFinite(value) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setShown(Math.round(value * easeOut(progress)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return <span aria-label={String(value)}>{shown.toLocaleString("en-US")}</span>;
}
