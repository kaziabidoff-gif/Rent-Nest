import { AiChatbotMessage } from "./chatbot-message";
import type { CHATBOT_STRINGS } from "./chatbot.strings";
import type { ChatMessage } from "./chatbot.types";
import type { ErrorKey } from "./use-chat";

/** The greeting, the messages so far, suggested questions, the typing dots and any error. */
export function ChatbotConversation({
  strings,
  messages,
  sending,
  error,
  onStarter,
  onRetry,
  onNavigate,
}: {
  strings: (typeof CHATBOT_STRINGS)["en"] | (typeof CHATBOT_STRINGS)["bn"];
  messages: ChatMessage[];
  sending: boolean;
  error: ErrorKey | null;
  onStarter: (question: string) => void;
  onRetry: () => void;
  onNavigate: () => void;
}) {
  return (
    <>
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
            <button key={starter} type="button" onClick={() => onStarter(starter)}>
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
          <button type="button" onClick={onRetry}>
            {strings.retry}
          </button>
        </div>
      )}
    </>
  );
}
