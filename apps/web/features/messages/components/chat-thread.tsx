"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import { MESSAGE_STRINGS } from "../messages.strings";
import type { Conversation } from "../use-conversation";
import { ChatComposer } from "./chat-composer";
import { MessageBubble } from "./message-bubble";
import { NextStepLink } from "./next-step-link";

export function ChatThread({
  chat,
  basePath,
  onDetails,
}: {
  chat: Conversation;
  basePath: string;
  onDetails: () => void;
}) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];
  const log = useRef<HTMLOListElement>(null);
  const { detail, messages, outbox, hidden, notice } = chat;
  const count = messages.length + outbox.length;

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [count]);

  if (!detail)
    return (
      <section className="chat-thread panel">
        <Link href={basePath}>← {s.back}</Link>
        <p role="status">{chat.failed ? s.loadFailed : s.loading}</p>
      </section>
    );

  const lastMine = messages.findLast((message) => message.from === "me");
  const seen =
    lastMine && chat.otherReadAt && new Date(chat.otherReadAt) >= new Date(lastMine.createdAt);

  return (
    <section className="chat-thread panel" aria-label={detail.other.name}>
      <header className="chat-head">
        <Link href={basePath} className="chat-back" aria-label={s.back}>
          ←
        </Link>
        <div>
          <h2>{detail.other.name}</h2>
          <Link href={`/listings/${detail.listing.id}`}>{detail.listing.title}</Link>
        </div>
        <button type="button" className="chat-details-toggle" onClick={onDetails}>
          <Icon name="alert" size={18} />
          <span className="sr-only">{s.details}</span>
        </button>
      </header>
      {!detail.contacts.open && (
        <p className="chat-lock">
          <Icon name="shield" size={16} />
          {detail.contacts.byAgreement ? s.lockNotice : s.lockNoticeBooking}
        </p>
      )}
      <ol className="chat-log" ref={log} aria-live="polite">
        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            status={message === lastMine ? (seen ? s.seen : s.sent) : undefined}
          />
        ))}
        {outbox.map((item) => (
          <li key={item.clientKey} className="chat-message is-me">
            <div className="chat-bubble">{item.text}</div>
            {item.status === "sending" ? (
              <small>{s.sending}</small>
            ) : (
              <button type="button" className="link-button" onClick={() => void chat.retry(item)}>
                {s.notSent}
              </button>
            )}
          </li>
        ))}
      </ol>
      {hidden.length > 0 && (
        <p className="chat-note" role="status">
          {hidden.every((kind) => kind === "CODE") ? s.codeHiddenNote : s.hiddenNote}
        </p>
      )}
      {notice && (
        <p className="chat-note" role="alert">
          {notice}
        </p>
      )}
      <NextStepLink detail={detail} className="chat-next" />
      <ChatComposer chat={chat} />
    </section>
  );
}
