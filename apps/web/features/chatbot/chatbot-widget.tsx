"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import { ChatbotConversation } from "./chatbot-conversation";
import { CHATBOT_STRINGS } from "./chatbot.strings";
import { MAX_MESSAGE_LENGTH, OPEN_CHATBOT } from "./chatbot.types";
import { useChat } from "./use-chat";
import "./chatbot.css";

/** Floating assistant on every page. It lives in the root layout, so the conversation survives page changes. */
export function AiChatbotWidget() {
  const { lang } = useT();
  const strings = CHATBOT_STRINGS[lang];
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const { messages, sending, error, send: sendToChat, retry: retryLast } = useChat();
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  // The "Ask AI" row in the inbox opens the assistant from outside this component.
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_CHATBOT, show);
    return () => window.removeEventListener(OPEN_CHATBOT, show);
  }, []);

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, messages, sending, error]);

  function close() {
    setOpen(false);
    // The launcher is hidden until the next render.
    requestAnimationFrame(() => launcher.current?.focus());
  }

  function send(text: string) {
    if (!sendToChat(text)) return;
    setDraft("");
    input.current?.focus();
  }

  function retry() {
    if (retryLast()) input.current?.focus();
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
            <ChatbotConversation
              strings={strings}
              messages={messages}
              sending={sending}
              error={error}
              onStarter={send}
              onRetry={retry}
              onNavigate={onNavigate}
            />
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
