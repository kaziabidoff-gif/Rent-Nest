// Feature: AI Chatbot Assistant (Maisha)
import type { Block, Segment } from "./ai-chatbot-types";

// [label](/path) | bare /listings/<uuid> | **bold**. Only same-site paths match ("//host" does not), so no outside link is ever rendered.
const TOKEN =
  /\[([^\]\n]+)\]\((\/(?!\/)[^()\s\\]*)\)|(\/listings\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})|\*\*([^*\n]+)\*\*/gi;

/** Splits one line into text, bold and link pieces. The result is rendered as React text, never as HTML. */
export function parseSegments(line: string, listingLabel: string): Segment[] {
  const segments: Segment[] = [];
  let end = 0;
  for (const match of line.matchAll(TOKEN)) {
    if (match.index > end) segments.push({ type: "text", text: line.slice(end, match.index) });
    const [whole, label, href, bareListing, bold] = match;
    if (href) segments.push({ type: "link", text: label.replaceAll("**", ""), href });
    else if (bareListing) segments.push({ type: "link", text: listingLabel, href: bareListing });
    // A bold link, "**[Title](/listings/…)**", keeps the link.
    else if (/\]\(\//.test(bold)) segments.push(...parseSegments(bold, listingLabel));
    else segments.push({ type: "bold", text: bold });
    end = match.index + whole.length;
  }
  if (end < line.length) segments.push({ type: "text", text: line.slice(end) });
  return segments;
}

/** Turns a reply into paragraphs and bullet lists. */
export function parseReply(reply: string, listingLabel: string): Block[] {
  const blocks: Block[] = [];
  for (const rawLine of reply.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const segments = parseSegments(bullet ? bullet[1] : line, listingLabel);
    const last = blocks.at(-1);
    if (!bullet) blocks.push({ type: "paragraph", segments });
    else if (last?.type === "list") last.items.push(segments);
    else blocks.push({ type: "list", items: [segments] });
  }
  return blocks;
}
