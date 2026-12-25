"use client";

import { useAuth } from "@clerk/nextjs";
import { useState, type FormEvent } from "react";
import { useT } from "@/shared/i18n/provider";
import { messagesApi } from "../messages.api";
import { MESSAGE_STRINGS } from "../messages.strings";

export function MessageGuests({ sessionId }: { sessionId: string }) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];
  const { getToken } = useAuth();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [clientKey, setClientKey] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const token = await getToken();
      if (!token) return;
      const { sent } = await messagesApi.messageGuests(token, sessionId, text, clientKey);
      setResult(`${s.guestsSent} ${sent}`);
      setOpen(false);
      setText("");
    } catch (cause) {
      setResult(cause instanceof Error ? cause.message : s.notSent);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {!open && (
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setClientKey(crypto.randomUUID());
            setResult("");
            setOpen(true);
          }}
        >
          {s.guestsTitle}
        </button>
      )}
      {open && (
        <form className="host-session-cancel" onSubmit={submit}>
          <label htmlFor={`guests-${sessionId}`}>{s.guestsHint}</label>
          <input
            id={`guests-${sessionId}`}
            required
            maxLength={2000}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit" className="button" disabled={busy}>
            {busy ? s.sending : s.send}
          </button>
        </form>
      )}
      {result && <p role="status">{result}</p>}
    </div>
  );
}
