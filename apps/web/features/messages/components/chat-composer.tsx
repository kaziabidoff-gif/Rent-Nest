"use client";

import { useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import { messagesApi } from "../messages.api";
import { MESSAGE_STRINGS, READY_QUESTIONS } from "../messages.strings";
import type { Conversation } from "../use-conversation";
import { HostTools } from "./host-tools";

const MAX_LENGTH = 2000;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function ChatComposer({ chat }: { chat: Conversation }) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];
  const [photoError, setPhotoError] = useState(false);
  const detail = chat.detail!;

  if (!detail.canSend) return <p className="chat-note">{s.cannotSend}</p>;

  function submit(event: FormEvent) {
    event.preventDefault();
    chat.send(chat.draft);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter also confirms a word in Bangla input methods; only a plain Enter sends.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      chat.send(chat.draft);
    }
  }

  function pickPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const usable = PHOTO_TYPES.includes(file.type) && file.size <= MAX_PHOTO_BYTES;
    setPhotoError(!usable);
    if (usable)
      void chat.act((token) => messagesApi.sendPhoto(token, detail.id, file, crypto.randomUUID()));
  }

  return (
    <div className="chat-composer">
      {detail.side === "guest" ? (
        <ul className="chat-chips">
          {READY_QUESTIONS[lang][detail.listing.listingType].map((question) => (
            <li key={question}>
              <button type="button" className="chat-chip" onClick={() => chat.send(question)}>
                {question}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <HostTools chat={chat} />
      )}
      {photoError && (
        <p className="chat-note" role="alert">
          {s.photoRule}
        </p>
      )}
      <form onSubmit={submit}>
        {detail.contacts.open && (
          <label className="chat-photo" title={s.photo}>
            <Icon name="plus" size={20} />
            <span className="sr-only">{s.photo}</span>
            <input type="file" accept={PHOTO_TYPES.join(",")} onChange={pickPhoto} />
          </label>
        )}
        <textarea
          rows={1}
          maxLength={MAX_LENGTH}
          value={chat.draft}
          onChange={(event) => chat.setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={s.placeholder}
          aria-label={s.placeholder}
        />
        <button type="submit" className="button" disabled={!chat.draft.trim()}>
          {s.send}
        </button>
      </form>
      <small className="muted">{s.codeWarning}</small>
    </div>
  );
}
