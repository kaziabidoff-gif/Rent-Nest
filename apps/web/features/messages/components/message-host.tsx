"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "@/shared/i18n/provider";
import { messagesApi } from "../messages.api";
import { MESSAGE_STRINGS, READY_QUESTIONS } from "../messages.strings";
import type { ListingType } from "../messages.types";
import { ContactNotice } from "./contact-notice";
import "../messages.css";

/** The first message about a listing. It opens the chat where the conversation then continues. */
export function MessageHost({
  listingId,
  listingType,
}: {
  listingId: string;
  listingType: ListingType;
}) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];
  const { getToken, isSignedIn } = useAuth();
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // One key for this form, so pressing Send again after a failure cannot post twice.
  const [clientKey, setClientKey] = useState(() => crypto.randomUUID());

  if (!isSignedIn)
    return (
      <Link
        id="message-owner"
        className="button secondary"
        href={`/sign-in?redirect_url=/listings/${listingId}`}
      >
        {s.messageHost}
      </Link>
    );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) return;
      const { conversationId } = await messagesApi.start(token, listingId, text, clientKey);
      setClientKey(crypto.randomUUID());
      router.push(`/dashboard/inbox/${conversationId}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : s.notSent);
      setBusy(false);
    }
  }

  return (
    <form id="message-owner" className="message-host" onSubmit={submit}>
      <h3>{s.messageHost}</h3>
      <div className="message-host-chips">
        {READY_QUESTIONS[lang][listingType].map((question) => (
          <button
            key={question}
            type="button"
            className="chat-chip"
            onClick={() => setText(question)}
          >
            {question}
          </button>
        ))}
      </div>
      <textarea
        required
        maxLength={2000}
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label={s.askQuestion}
        placeholder={s.placeholder}
      />
      {listingType !== "LONG_TERM" && <ContactNotice />}
      <button type="submit" className="button secondary" disabled={busy || !text.trim()}>
        {busy ? s.sending : s.send}
      </button>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
