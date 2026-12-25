import { MessageType, type Message } from "@prisma/client";
import { hideContacts } from "../../core/contact-filter";
import { r2Storage } from "../media/media.storage";

const MONEY_WORDS =
  /bkash|bikash|nagad|rocket|advance|bank transfer|বিকাশ|নগদ|রকেট|অ্যাডভান্স|অগ্রিম/i;

/** Messages saved before this feature may still hold a number, so it is masked while reading. */
export function shownText(message: { message: string; type?: MessageType }, open: boolean) {
  if (open || message.type === MessageType.AUTOMATIC) return message.message;
  return hideContacts(message.message).text;
}

/** Names come from the sign-in service, so they are checked too. */
export const shownName = (person: { firstName: string; lastName: string | null }) =>
  hideContacts(`${person.firstName} ${person.lastName ?? ""}`).text;

export function listingPhoto(listing: { media: { fileUrl: string | null; storageKey: string }[] }) {
  const photo = listing.media[0];
  return photo ? fileUrl(photo.storageKey, photo.fileUrl) : Promise.resolve(null);
}

export async function fileUrl(storageKey: string, storedUrl: string | null = null) {
  if (storedUrl) return storedUrl;
  const publicUrl = r2Storage.publicUrlFor(storageKey);
  if (publicUrl) return publicUrl;
  if (!r2Storage.isConfigured()) return null;
  return r2Storage.createPresignedDownloadUrl(storageKey);
}

/** What the other person wrote may ask for money before anything is settled. */
export async function serializeMessage(
  message: Message,
  viewerId: string,
  { open, settled }: { open: boolean; settled: boolean },
) {
  const mine = message.senderId === viewerId;
  return {
    id: message.id,
    from: message.senderId === null ? "system" : mine ? "me" : "them",
    type: message.type,
    text: shownText(message, open),
    createdAt: message.createdAt,
    clientKey: mine ? message.clientKey : null,
    event:
      message.type === MessageType.AUTOMATIC ? (message.eventKey?.split(":")[0] ?? null) : null,
    eventAt: message.eventAt,
    photoUrl: message.photoKey && open ? await fileUrl(message.photoKey) : null,
    moneyWarning: !mine && !settled && MONEY_WORDS.test(message.message),
  };
}
