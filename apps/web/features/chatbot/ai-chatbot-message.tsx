// Feature: AI Chatbot Assistant (Maisha)
import Link from "next/link";
import { parseReply } from "./ai-chatbot-parse";
import type { ChatRole, Segment } from "./ai-chatbot-types";

type Props = {
  role: ChatRole;
  content: string;
  author: string;
  listingLabel: string;
  onNavigate?: () => void;
};

function Segments({ segments, onNavigate }: { segments: Segment[]; onNavigate?: () => void }) {
  return segments.map((segment, index) => {
    if (segment.type === "link")
      return (
        <Link key={index} href={segment.href} onClick={onNavigate}>
          {segment.text}
        </Link>
      );
    return segment.type === "bold" ? (
      <strong key={index}>{segment.text}</strong>
    ) : (
      <span key={index}>{segment.text}</span>
    );
  });
}

/** One chat bubble. Only assistant replies are parsed for links and lists; what the user typed is shown as is. */
export function AiChatbotMessage({ role, content, author, listingLabel, onNavigate }: Props) {
  return (
    <div className={`ai-chatbot-message is-${role}`}>
      <span className="ai-chatbot-sr">{author}: </span>
      {role === "user" ? (
        <p>{content}</p>
      ) : (
        parseReply(content, listingLabel).map((block, index) =>
          block.type === "list" ? (
            <ul key={index}>
              {block.items.map((segments, item) => (
                <li key={item}>
                  <Segments segments={segments} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          ) : (
            <p key={index}>
              <Segments segments={block.segments} onNavigate={onNavigate} />
            </p>
          ),
        )
      )}
    </div>
  );
}
