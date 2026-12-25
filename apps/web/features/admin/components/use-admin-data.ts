"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../../../shared/api/client";

type Result<T> = { key: string; data?: T; error?: string };

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  if (error instanceof ApiError) {
    const details = error.details.map((item) => item.message).join(" ");
    return details ? `${error.message} ${details}` : error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

/**
 * Loads admin data with the current Clerk token. `key` identifies the request (include every filter in it);
 * a result is shown only while its key is current, so stale responses never flash on screen.
 */
export function useAdminData<T>(key: string, load: (token: string) => Promise<T>) {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [result, setResult] = useState<Result<T> | null>(null);
  const [version, setVersion] = useState(0);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const requestKey = `${key}#${version}`;

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("Your session has expired. Sign in again.");
        const data = await loadRef.current(token);
        if (!cancelled) setResult({ key: requestKey, data });
      } catch (error) {
        if (!cancelled) setResult({ key: requestKey, error: errorMessage(error) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requestKey, isLoaded, isSignedIn, getToken]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const current = result?.key === requestKey ? result : null;
  return { data: current?.data, error: current?.error, loading: !current, reload };
}

/** Runs one admin mutation with a fresh token and tracks its pending/error/success state. */
export function useAdminAction() {
  const { getToken } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = useCallback(
    async <T>(action: (token: string) => Promise<T>, success?: string): Promise<T | undefined> => {
      setPending(true);
      setError(null);
      setNotice(null);
      try {
        const token = await getToken();
        if (!token) throw new Error("Your session has expired. Sign in again.");
        const result = await action(token);
        if (success) setNotice(success);
        return result;
      } catch (caught) {
        setError(errorMessage(caught));
        return undefined;
      } finally {
        setPending(false);
      }
    },
    [getToken],
  );

  return { run, pending, error, notice, setError, setNotice };
}
