"use client";

import { useAuth } from "@clerk/nextjs";
import { useState } from "react";
import { messagesApi } from "./messages.api";
import type { ConversationSummary, Side } from "./messages.types";
import { usePolling } from "./use-polling";

const REFRESH_MS = 30_000;

export function useInbox(side: Side, unreadOnly: boolean, search: string) {
  const { getToken, isLoaded } = useAuth();
  const [rows, setRows] = useState<ConversationSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  async function load() {
    try {
      const token = await getToken();
      if (!token) return;
      setRows(await messagesApi.list(token, side, unreadOnly, search));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  usePolling(load, REFRESH_MS, `${isLoaded}:${side}:${unreadOnly}:${search}`);
  return { rows, failed, reload: load };
}
