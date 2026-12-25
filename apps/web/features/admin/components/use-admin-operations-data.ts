"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";
import { apiRequest as sharedRequest } from "@/shared/api/client";

async function apiRequest<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  return sharedRequest<T>(`/api/v1/admin${path}`, token, init);
}

export function useAdminData<T>(path: string) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const request = useCallback(
    async (requestPath: string, init?: RequestInit) => {
      const token = await getToken();
      if (!token) throw new Error("Sign in with an administrator account.");
      return apiRequest<T>(token, requestPath, init);
    },
    [getToken],
  );
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let live = true;
    void (async () => {
      setBusy(true);
      setError("");
      try {
        const value = await request(path);
        if (live) setData(value);
      } catch (cause) {
        if (live) setError(cause instanceof Error ? cause.message : "Could not load admin data.");
      } finally {
        if (live) setBusy(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [isLoaded, isSignedIn, path, request, version]);
  return {
    data,
    error,
    busy,
    signedIn: isLoaded && isSignedIn,
    authLoaded: isLoaded,
    request,
    reload,
    setError,
  };
}
