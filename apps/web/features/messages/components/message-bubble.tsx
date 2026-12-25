"use client";

import { useT } from "@/shared/i18n/provider";
import { clockTime, dayAndTime } from "../messages.format";
import { MESSAGE_STRINGS } from "../messages.strings";
import type { ChatMessage } from "../messages.types";

/** Text is shown as plain text, so nothing anyone writes can become a link. */
export function MessageBubble({ message, status }: { message: ChatMessage; status?: string }) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];

  if (message.from === "system")
    return (
      <li className="chat-system">
        {message.event ? s[message.event] : message.text}
        {message.eventAt && <time>{dayAndTime(lang, message.eventAt)}</time>}
      </li>
    );

  return (
    <li className={`chat-message is-${message.from}`}>
      <div className="chat-bubble">
        {message.photoUrl ? (
          <img src={message.photoUrl} alt={s.photoLabel} />
        ) : message.type === "PHOTO" ? (
          s.photoLabel
        ) : (
          message.text
        )}
      </div>
      <small>
        <time dateTime={message.createdAt}>{clockTime(lang, message.createdAt)}</time>
        {status && ` · ${status}`}
      </small>
      {message.moneyWarning && <p className="chat-warning">{s.moneyWarning}</p>}
    </li>
  );
}
