"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";
import { messagesApi } from "./messages.api";
import { usePolling } from "./use-polling";

export const MESSAGES_CHANGED = "rentnest:messages-changed";
const REFRESH_MS = 30_000;
const NONE = { guest: 0, host: 0, total: 0 };

/** Unread conversations for the Inbox buttons. A failed count is left as it was. */
export function useUnreadMessages(enabled: boolean, pathname: string) {
  const { getToken } = useAuth();
  const [counts, setCounts] = useState(NONE);
  const load = useCallback(async () => {
    if (!enabled) return;
    try {
      const token = await getToken();
      if (token) setCounts(await messagesApi.unreadCounts(token));
    } catch {
      // The inbox itself shows real errors.
    }
  }, [enabled, getToken]);

  usePolling(load, REFRESH_MS, `${enabled}:${pathname}`);
  useEffect(() => {
    window.addEventListener(MESSAGES_CHANGED, load);
    return () => window.removeEventListener(MESSAGES_CHANGED, load);
  }, [load]);

  return enabled ? counts : NONE;
}
