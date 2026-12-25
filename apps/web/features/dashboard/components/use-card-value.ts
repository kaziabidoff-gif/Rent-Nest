"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";

export type CardState = "loading" | "ready" | "error" | "soon";

/** Loads one card's number with the user's token. Each card is independent so one failure never blanks the page. */
export function useCardValue<T>(load: (token: string) => Promise<T>): {
  state: Exclude<CardState, "soon">;
  value: T | null;
  retry: () => void;
} {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [result, setResult] = useState<{ state: "loading" | "ready" | "error"; value: T | null }>({
    state: "loading",
    value: null,
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("no token");
        const value = await load(token);
        if (!cancelled) setResult({ state: "ready", value });
      } catch {
        if (!cancelled) setResult({ state: "error", value: null });
      }
    })();
    return () => {
      cancelled = true;
    };
    // `load` is a module-level function in every caller, so it is stable.
  }, [isLoaded, isSignedIn, getToken, load, attempt]);

  const retry = useCallback(() => {
    setResult({ state: "loading", value: null });
    setAttempt((value) => value + 1);
  }, []);
  return { ...result, retry };
}
