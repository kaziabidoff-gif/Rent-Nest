"use client";

import Link from "next/link";
import { OPEN_CHATBOT } from "@/features/chatbot/chatbot.types";
import { useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import { listTime } from "../messages.format";
import { MESSAGE_STRINGS } from "../messages.strings";
import type { Side } from "../messages.types";
import { useInbox } from "../use-inbox";

export function ConversationList({
  side,
  basePath,
  activeId,
}: {
  side: Side;
  basePath: string;
  activeId?: string;
}) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState("");
  const { rows, failed, reload } = useInbox(side, unreadOnly, search.trim());

  return (
    <section className="chat-list panel" aria-label={s.title}>
      <h2>{s.title}</h2>
      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={s.search}
        aria-label={s.search}
      />
      <div className="chat-filters">
        {[false, true].map((value) => (
          <button
            key={String(value)}
            type="button"
            className="chat-chip"
            aria-pressed={unreadOnly === value}
            onClick={() => setUnreadOnly(value)}
          >
            {value ? s.unread : s.all}
          </button>
        ))}
      </div>
      {side === "guest" && (
        <button
          type="button"
          className="chat-row chat-row-ai"
          onClick={() => window.dispatchEvent(new Event(OPEN_CHATBOT))}
        >
          <span className="chat-thumb">
            <Icon name="spark" size={20} />
          </span>
          <span className="chat-row-text">
            <strong>{s.askAi}</strong>
            <span>{s.askAiHint}</span>
          </span>
        </button>
      )}
      {failed && (
        <p role="alert">
          {s.loadFailed}{" "}
          <button type="button" className="link-button" onClick={() => void reload()}>
            {s.retry}
          </button>
        </p>
      )}
      {!rows && !failed && <p role="status">{s.loading}</p>}
      {rows?.length === 0 && <p className="muted">{unreadOnly ? s.emptyUnread : s.empty}</p>}
      <ul>
        {rows?.map((row) => (
          <li key={row.id}>
            <Link
              className={`chat-row${row.unread ? " is-unread" : ""}`}
              href={`${basePath}/${row.id}`}
              aria-current={row.id === activeId ? "page" : undefined}
            >
              <span className="chat-thumb">
                {row.listing.photoUrl ? (
                  <img src={row.listing.photoUrl} alt="" />
                ) : (
                  <Icon name="home" size={20} />
                )}
              </span>
              <span className="chat-row-text">
                <strong>{row.name}</strong>
                <span>
                  {row.lastMessage?.mine ? `${s.you}: ` : ""}
                  {row.lastMessage?.type === "PHOTO" ? s.photoLabel : row.lastMessage?.text}
                </span>
                <small>{row.listing.title}</small>
              </span>
              <span className="chat-row-meta">
                <time dateTime={row.lastMessageAt}>{listTime(lang, row.lastMessageAt)}</time>
                {row.unread && (
                  <span className="chat-dot">
                    <span className="sr-only">{s.unread}</span>
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
