"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useT } from "../../../shared/i18n/provider";
import { Skeleton } from "../../../shared/ui/states";

export type CardState = "loading" | "ready" | "error" | "soon";

/** One overview card. A `soon` card is muted and never a link; a failing card shows its own Retry. */
export function StatCard({ label, value, href, state, onRetry }: { label: string; value?: React.ReactNode; href?: string; state: CardState; onRetry?: () => void }) {
  const { t } = useT();
  const body = (
    <>
      <span className="stat-label">{label}</span>
      {state === "loading" && <Skeleton height={28} width={60} />}
      {state === "ready" && <span className="stat-value">{value}</span>}
      {state === "soon" && <span className="stat-soon">{t("card.soon")}</span>}
      {state === "error" && <span className="stat-error">{t("state.error")}</span>}
    </>
  );
  if (state === "error") {
    return <div className="stat-card is-error">{body}<button type="button" className="stat-retry" onClick={onRetry}>{t("state.retry")}</button></div>;
  }
  if (state === "soon") return <div className="stat-card is-soon" aria-disabled="true">{body}</div>;
  if (href && state === "ready") return <Link className="stat-card is-link" href={href}>{body}</Link>;
  return <div className="stat-card">{body}</div>;
}

/** Loads one card's number with the user's token. Each card is independent so one failure never blanks the page. */
export function useCardValue<T>(load: (token: string) => Promise<T>): { state: Exclude<CardState, "soon">; value: T | null; retry: () => void } {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [result, setResult] = useState<{ state: "loading" | "ready" | "error"; value: T | null }>({ state: "loading", value: null });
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
    return () => { cancelled = true; };
    // `load` is a module-level function in every caller, so it is stable.
  }, [isLoaded, isSignedIn, getToken, load, attempt]);

  const retry = useCallback(() => { setResult({ state: "loading", value: null }); setAttempt((value) => value + 1); }, []);
  return { ...result, retry };
}
