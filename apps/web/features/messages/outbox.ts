/** What has been typed or sent but not yet saved, kept in the browser so a reload loses nothing. */
export type Outgoing = { clientKey: string; text: string; status: "sending" | "failed" };
export type Stored = { draft: string; outbox: Outgoing[] };

const keyFor = (conversationId: string) => `rn_chat_${conversationId}`;

export function readStored(conversationId: string): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(keyFor(conversationId)) ?? "") as Stored;
    // Anything still marked as sending was interrupted, so the person is asked to try again.
    return {
      draft: String(stored.draft ?? ""),
      outbox: stored.outbox.map((item) => ({ ...item, status: "failed" })),
    };
  } catch {
    return { draft: "", outbox: [] };
  }
}

export function writeStored(conversationId: string, stored: Stored) {
  try {
    if (!stored.draft && !stored.outbox.length) localStorage.removeItem(keyFor(conversationId));
    else localStorage.setItem(keyFor(conversationId), JSON.stringify(stored));
  } catch {
    // Private browsing may refuse storage; the chat still works.
  }
}
