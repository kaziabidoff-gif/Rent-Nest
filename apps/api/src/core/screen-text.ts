import { hideContacts } from "./contact-filter";
import { prisma } from "./db";
import { findMisconduct } from "./misconduct";

export type TextPlace =
  "MESSAGE" | "INQUIRY" | "VISIT_NOTE" | "CANCEL_REASON" | "REVIEW" | "DISPLAY_NAME" | "LISTING";

/** The person is known by our id, or on listing routes only by their Clerk id. */
export type Writer = { id: string } | { clerkUserId: string };

type Options = { earlier?: readonly string[]; contactsOpen?: boolean };

async function writerId(writer: Writer) {
  if ("id" in writer) return writer.id;
  const user = await prisma.user.findUnique({
    where: { clerkUserId: writer.clerkUserId },
    select: { id: true },
  });
  return user?.id;
}

/** Cleans text before it is saved, and notes what was hidden or looked like getting around the app. */
export async function screenText(
  writer: Writer,
  place: TextPlace,
  text: string,
  options: Options = {},
) {
  const result = hideContacts(text, options);
  const misconduct = findMisconduct(text, options);
  if (result.hidden.length || misconduct.length) {
    try {
      const userId = await writerId(writer);
      if (userId)
        await prisma.safetyFlag.create({
          data: { userId, place, hidden: result.hidden, misconduct },
        });
    } catch (error) {
      // The text is still cleaned; a lost count must not stop someone saving their work.
      console.error("Safety flag was not saved", error);
    }
  }
  return result;
}
