"use client";

import { useEffect, useRef } from "react";

/** Runs now and then every `ms`. A hidden tab makes no requests, and catches up when shown again. */
export function usePolling(run: () => Promise<void> | void, ms: number, key: string) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void latest.current();
    };
    tick();
    const timer = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [ms, key]);
}
