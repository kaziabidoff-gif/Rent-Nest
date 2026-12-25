"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import { messagesApi } from "../messages.api";
import { MESSAGE_STRINGS } from "../messages.strings";
import type { SavedReply } from "../messages.types";
import type { Conversation } from "../use-conversation";

/** Saved replies and "Write a reply with AI". Both only fill the box; the host presses Send. */
export function HostTools({ chat }: { chat: Conversation }) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];
  const [replies, setReplies] = useState<SavedReply[]>([]);
  const [writing, setWriting] = useState(false);
  const { withToken, act, setDraft, draft, detail } = chat;

  useEffect(() => {
    void withToken(messagesApi.savedReplies)
      .then(setReplies)
      .catch(() => setReplies([]));
  }, [withToken]);

  const refresh = async () => setReplies(await withToken(messagesApi.savedReplies));

  async function writeWithAi() {
    setWriting(true);
    await act(async (token) => setDraft((await messagesApi.suggestReply(token, detail!.id)).text));
    setWriting(false);
  }

  // "Draft a reply with AI" on the Today screen arrives here with ?draft=1.
  const drafted = useRef(false);
  useEffect(() => {
    if (drafted.current || !detail?.id) return;
    if (new URLSearchParams(window.location.search).get("draft") !== "1") return;
    drafted.current = true;
    queueMicrotask(() => void writeWithAi());
  });

  return (
    <div className="chat-tools">
      <ul className="chat-chips" aria-label={s.savedReplies}>
        {replies.map((reply) => (
          <li key={reply.id}>
            <button type="button" className="chat-chip" onClick={() => setDraft(reply.text)}>
              {reply.text}
            </button>
            <button
              type="button"
              className="chat-chip-remove"
              aria-label={`${s.deleteReply}: ${reply.text}`}
              onClick={() =>
                void act((token) => messagesApi.deleteReply(token, reply.id)).then(refresh)
              }
            >
              <Icon name="close" size={14} />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="link-button" disabled={writing} onClick={writeWithAi}>
        {writing ? s.writing : s.writeAi}
      </button>
      {draft.trim() && (
        <button
          type="button"
          className="link-button"
          onClick={() => void act((token) => messagesApi.saveReply(token, draft)).then(refresh)}
        >
          {s.saveThis}
        </button>
      )}
      <small className="muted">{s.aiNote}</small>
    </div>
  );
}
