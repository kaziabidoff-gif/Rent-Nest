"use client";

import { useState, type FormEvent } from "react";
import { useT } from "@/shared/i18n/provider";
import { messagesApi } from "../messages.api";
import { MESSAGE_STRINGS } from "../messages.strings";
import type { Conversation } from "../use-conversation";

export function ContactShare({ chat }: { chat: Conversation }) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];
  const detail = chat.detail!;
  const { contacts } = detail;
  const [phone, setPhone] = useState(contacts.myPhone ?? "");

  const phoneField = (
    <label>
      {s.yourPhone}
      <input
        type="tel"
        inputMode="tel"
        required
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
      />
    </label>
  );
  const submit = (action: (token: string) => Promise<unknown>) => (event: FormEvent) => {
    event.preventDefault();
    void chat.act(action);
  };
  const ask = submit((token) => messagesApi.askToShare(token, detail.id, phone));

  if (contacts.card)
    return (
      <div className="chat-card">
        <h3>{s.contactCard}</h3>
        <p>{contacts.card.name}</p>
        {contacts.card.phone && <p>{contacts.card.phone}</p>}
        {contacts.card.email && <p>{contacts.card.email}</p>}
        {!contacts.byAgreement && !contacts.myPhone && (
          <form onSubmit={ask}>
            <p className="muted">{s.addPhone}</p>
            {phoneField}
            <button type="submit" className="button secondary">
              {s.save}
            </button>
          </form>
        )}
      </div>
    );

  if (!contacts.byAgreement || !detail.canSend) return null;

  if (contacts.request === "waiting") return <p className="chat-card">{s.shareWaiting}</p>;

  if (contacts.request === "asked")
    return (
      <form
        className="chat-card"
        onSubmit={submit((token) => messagesApi.answerShare(token, detail.id, true, phone))}
      >
        <h3>
          {detail.other.name} {s.wantsSwap}
        </h3>
        <p className="muted">{s.swapBody}</p>
        {phoneField}
        <div className="form-actions">
          <button type="submit" className="button">
            {s.agree}
          </button>
          <button
            type="button"
            className="button secondary"
            onClick={() =>
              void chat.act((token) => messagesApi.answerShare(token, detail.id, false, ""))
            }
          >
            {s.notNow}
          </button>
        </div>
      </form>
    );

  return (
    <form className="chat-card" onSubmit={ask}>
      <h3>{s.swapTitle}</h3>
      <p className="muted">{s.swapBody}</p>
      {phoneField}
      <button type="submit" className="button secondary">
        {s.share}
      </button>
    </form>
  );
}
