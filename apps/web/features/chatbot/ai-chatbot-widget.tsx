// Feature: AI Chatbot Assistant (Maisha)
"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ApiError } from "../../shared/api/client";
import { useT } from "../../shared/i18n/provider";
import { Icon } from "../../shared/ui/icons/icon";
import { sendChatMessage } from "./ai-chatbot-api";
import { AiChatbotMessage } from "./ai-chatbot-message";
import { CHATBOT_STRINGS } from "./ai-chatbot-strings";
import { MAX_MESSAGE_LENGTH, type ChatMessage } from "./ai-chatbot-types";
import "./ai-chatbot.css";

type ErrorKey = "errorGeneric" | "errorUnavailable" | "errorRateLimited" | "errorNetwork";

function errorKey(error: unknown): ErrorKey {
  if (!(error instanceof ApiError)) return "errorGeneric";
  if (error.status === 0) return "errorNetwork";
  if (error.status === 429) return "errorRateLimited";
  return error.status === 503 ? "errorUnavailable" : "errorGeneric";
}

/** Floating assistant on every page. It lives in the root layout, so the conversation survives page changes. */
export function AiChatbotWidget() {
  const { lang } = useT();
  const strings = CHATBOT_STRINGS[lang];
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, messages, sending, error]);

  function close() {
    setOpen(false);
    // The launcher is hidden until the next render.
    requestAnimationFrame(() => launcher.current?.focus());
  }

  async function ask(question: ChatMessage, history: ChatMessage[]) {
    setMessages([...history, question]);
    setError(null);
    setSending(true);
    try {
      const reply = await sendChatMessage(question.content, history);
      setMessages([
        ...history,
        question,
        { id: nextId.current++, role: "assistant", content: reply },
      ]);
    } catch (caught) {
      setError(errorKey(caught));
    } finally {
      setSending(false);
    }
  }

  function send(text: string) {
    const content = text.trim();
    if (!content || sending) return;
    setDraft("");
    input.current?.focus();
    void ask({ id: nextId.current++, role: "user", content }, messages);
  }

  function retry() {
    const question = messages.at(-1);
    if (question?.role !== "user" || sending) return;
    input.current?.focus();
    void ask(question, messages.slice(0, -1));
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    send(draft);
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter also confirms a word in Bangla input methods; only a plain Enter sends.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(draft);
    }
  }

  /** On phones the panel covers the page, so following a link closes it. */
  function onNavigate() {
    if (window.matchMedia("(max-width:750px)").matches) setOpen(false);
  }

  return (
    <>
      <button
        ref={launcher}
        type="button"
        className="ai-chatbot-launcher"
        hidden={open}
        aria-label={strings.open}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Icon name="spark" size={26} />
      </button>
      {open && (
        <div
          className="ai-chatbot-panel"
          role="dialog"
          aria-labelledby="ai-chatbot-title"
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        >
          <div className="ai-chatbot-head">
            <Icon name="spark" size={22} />
            <div>
              <h2 id="ai-chatbot-title">{strings.title}</h2>
              <p>{strings.subtitle}</p>
            </div>
            <button type="button" aria-label={strings.close} onClick={close}>
              <Icon name="close" />
            </button>
          </div>

          <div
            ref={log}
            className="ai-chatbot-log"
            role="log"
            aria-label={strings.title}
            aria-busy={sending}
            tabIndex={0}
          >
            <AiChatbotMessage
              role="assistant"
              content={strings.greeting}
              author={strings.title}
              listingLabel={strings.viewListing}
            />
            {messages.map((message) => (
              <AiChatbotMessage
                key={message.id}
                role={message.role}
                content={message.content}
                author={message.role === "user" ? strings.you : strings.title}
                listingLabel={strings.viewListing}
                onNavigate={onNavigate}
              />
            ))}
            {messages.length === 0 && (
              <div className="ai-chatbot-chips" role="group" aria-label={strings.suggestions}>
                {strings.starters.map((starter) => (
                  <button key={starter} type="button" onClick={() => send(starter)}>
                    {starter}
                  </button>
                ))}
              </div>
            )}
            {sending && (
              <div className="ai-chatbot-message is-assistant ai-chatbot-typing">
                <span className="ai-chatbot-sr">{strings.typing}</span>
                <i aria-hidden="true" />
                <i aria-hidden="true" />
                <i aria-hidden="true" />
              </div>
            )}
            {error && (
              <div className="ai-chatbot-error" role="alert">
                <p>{strings[error]}</p>
                <button type="button" onClick={retry}>
                  {strings.retry}
                </button>
              </div>
            )}
          </div>

          <form className="ai-chatbot-form" onSubmit={onSubmit}>
            <textarea
              ref={input}
              rows={1}
              value={draft}
              maxLength={MAX_MESSAGE_LENGTH}
              placeholder={strings.placeholder}
              aria-label={strings.inputLabel}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onInputKeyDown}
            />
            <button type="submit" aria-label={strings.send} disabled={sending || !draft.trim()}>
              <Icon name="arrow" />
            </button>
          </form>
          <p className="ai-chatbot-note">{strings.note}</p>
        </div>
      )}
    </>
  );
}
