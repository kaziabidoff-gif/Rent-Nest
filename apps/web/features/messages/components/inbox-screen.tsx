"use client";

import { useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { MESSAGE_STRINGS } from "../messages.strings";
import type { Side } from "../messages.types";
import { useConversation } from "../use-conversation";
import { ChatSidePanel } from "./chat-side-panel";
import { ChatThread } from "./chat-thread";
import { ConversationList } from "./conversation-list";
import "../messages.css";

function OpenConversation({ id, basePath }: { id: string; basePath: string }) {
  const chat = useConversation(id);
  const [detailsOpen, setDetailsOpen] = useState(false);
  return (
    <>
      <ChatThread chat={chat} basePath={basePath} onDetails={() => setDetailsOpen(!detailsOpen)} />
      <ChatSidePanel chat={chat} open={detailsOpen} />
    </>
  );
}

/** Three columns on a computer. A phone shows the list, then one chat at a time. */
export function InboxScreen({ side, conversationId }: { side: Side; conversationId?: string }) {
  const { lang } = useT();
  const basePath = side === "host" ? "/host/inbox" : "/dashboard/inbox";
  return (
    <main className={`chat-layout${conversationId ? " has-chat" : ""}`}>
      <ConversationList side={side} basePath={basePath} activeId={conversationId} />
      {conversationId ? (
        // The key gives each chat its own draft and state.
        <OpenConversation key={conversationId} id={conversationId} basePath={basePath} />
      ) : (
        <p className="chat-empty muted">{MESSAGE_STRINGS[lang].pick}</p>
      )}
    </main>
  );
}
