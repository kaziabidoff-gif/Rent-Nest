"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import { ChatbotConversation } from "./chatbot-conversation";
import { CHATBOT_STRINGS } from "./chatbot.strings";
import { MAX_MESSAGE_LENGTH, OPEN_CHATBOT } from "./chatbot.types";
import { useChat } from "./use-chat";
import "./chatbot.css";

/**
 * The assistant panel. It lives in the root layout, so the conversation survives page changes.
 * It has no floating button of its own: each place that offers "Ask AI" calls openAssistant, so
 * nothing ever sits on top of a page's buttons or forms.
 */
export function AiChatbotWidget() {
  const { lang } = useT();
  const strings = CHATBOT_STRINGS[lang];
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const { messages, sending, error, send: sendToChat, retry: retryLast } = useChat();
  /** Whatever opened the panel, so focus can go back to it. */
  const opener = useRef<HTMLElement | null>(null);
  const sendFromOutside = useRef(sendToChat);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    sendFromOutside.current = sendToChat;
  }, [sendToChat]);

  // Every "Ask AI" button opens the assistant from outside this component, sometimes with a question.
  useEffect(() => {
    const show = (event: Event) => {
      opener.current = document.activeElement as HTMLElement | null;
      setOpen(true);
      const question = (event as CustomEvent<string | null>).detail;
      if (question) sendFromOutside.current(question);
    };
    window.addEventListener(OPEN_CHATBOT, show);
    return () => window.removeEventListener(OPEN_CHATBOT, show);
  }, []);

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, messages, sending, error]);

  function close() {
    setOpen(false);
    opener.current?.focus();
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
