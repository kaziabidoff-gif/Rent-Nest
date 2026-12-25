"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { messagesApi } from "./messages.api";
import type { ChatMessage, ConversationDetail, HiddenKind } from "./messages.types";
import { readStored, writeStored, type Outgoing, type Stored } from "./outbox";
import { usePolling } from "./use-polling";
import { MESSAGES_CHANGED } from "./use-unread-messages";

const REFRESH_MS = 5_000;

/** One open chat: its details, messages and everything still on its way. */
export function useConversation(id: string) {
  const { getToken, isLoaded } = useAuth();
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [otherReadAt, setOtherReadAt] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [hidden, setHidden] = useState<HiddenKind[]>([]);
  const [stored, setStored] = useState<Stored>(() =>
    typeof window === "undefined" ? { draft: "", outbox: [] } : readStored(id),
  );
  const readUpTo = useRef<string | null>(null);

  useEffect(() => writeStored(id, stored), [id, stored]);

  const withToken = useCallback(
    async <T>(work: (token: string) => Promise<T>) => {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      return work(token);
    },
    [getToken],
  );

  async function load() {
    try {
      const [next, chat] = await withToken((token) =>
        Promise.all([messagesApi.get(token, id), messagesApi.messages(token, id)]),
      );
      setDetail(next);
      setMessages(chat.messages);
      setOtherReadAt(chat.otherReadAt);
      setFailed(false);
      // Marked as read once for each new message that arrives while the chat is open.
      const newest = chat.messages.at(-1)?.id ?? null;
      if (newest && newest !== readUpTo.current) {
        readUpTo.current = newest;
        await withToken((token) => messagesApi.markRead(token, id));
        window.dispatchEvent(new Event(MESSAGES_CHANGED));
      }
    } catch {
      setFailed(true);
    }
  }

  usePolling(load, REFRESH_MS, `${isLoaded}:${id}`);

  const setDraft = (draft: string) => setStored((current) => ({ ...current, draft }));
  const setStatus = (item: Outgoing, status: Outgoing["status"]) =>
    setStored((current) => ({
      ...current,
      outbox: current.outbox.map((other) =>
        other.clientKey === item.clientKey ? { ...other, status } : other,
      ),
    }));

  /** Retrying uses the same key, so a message that did arrive is not sent twice. */
  async function deliver(item: Outgoing) {
    setStatus(item, "sending");
    setNotice(null);
    try {
      const result = await withToken((token) =>
        messagesApi.send(token, id, item.text, item.clientKey),
      );
      setHidden(result.hidden);
      setMessages((current) => [
        ...current.filter((message) => message.id !== result.message.id),
        result.message,
      ]);
      setStored((current) => ({
        ...current,
        outbox: current.outbox.filter((other) => other.clientKey !== item.clientKey),
      }));
    } catch (error) {
      setStatus(item, "failed");
      if (error instanceof ApiError && error.status > 0) setNotice(error.message);
    }
  }

  function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    // A second tap on the same words while they are on their way does nothing.
    if (stored.outbox.some((item) => item.status === "sending" && item.text === trimmed)) return;
    const item: Outgoing = { clientKey: crypto.randomUUID(), text: trimmed, status: "sending" };
    setStored((current) => ({ draft: "", outbox: [...current.outbox, item] }));
    void deliver(item);
  }

  /** For the side panel: run one action, then show what changed. */
  async function act(work: (token: string) => Promise<unknown>) {
    setNotice(null);
    try {
      await withToken(work);
      await load();
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : null);
      return false;
    }
  }

  return {
    detail,
    messages,
    otherReadAt,
    failed,
    notice,
    hidden,
    draft: stored.draft,
    outbox: stored.outbox,
    setDraft,
    send,
    retry: deliver,
    act,
    withToken,
    reload: load,
  };
}

export type Conversation = ReturnType<typeof useConversation>;
