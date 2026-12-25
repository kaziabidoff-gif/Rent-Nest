import { messagesApi } from "@/features/messages/messages.api";
import type { ConversationSummary } from "@/features/messages/messages.types";
import { apiRequest } from "@/shared/api/client";
import { seatsApi } from "../experiences/experiences.api";
import { summarizeHostBookings, type HostBooking } from "./booking-stats";

export type RequestedBooking = HostBooking & {
  id: string;
  endAt: string;
  listing: { title: string };
  customer: { firstName: string };
};
export type RequestedVisit = {
  id: string;
  status: string;
  scheduledAt: string;
  notes: string | null;
  inquiry: { listing: { title: string } };
  customer: { firstName: string };
};

const ANSWERABLE_VISITS = ["REQUESTED", "RESCHEDULE_REQUESTED", "CANCELLATION_REQUESTED"];

/** Everything on the Today screen, loaded together so it appears in one piece. */
export async function loadHostToday(token: string) {
  const [sessions, bookings, visits, conversations] = await Promise.all([
    seatsApi.hostSessions(token),
    apiRequest<RequestedBooking[]>("/api/v1/bookings/provider", token),
    apiRequest<RequestedVisit[]>("/api/v1/visits/provider", token),
    messagesApi.list(token, "host", true, ""),
  ]);
  return {
    sessions,
    requests: bookings.filter((booking) => booking.status === "PENDING_PROVIDER"),
    visits: visits.filter((visit) => ANSWERABLE_VISITS.includes(visit.status)),
    earnings: summarizeHostBookings(bookings),
    conversations: await withGuestWords(token, conversations),
  };
}

/**
 * A booking reminder also marks a chat unread. It is not something to reply to, so those chats show
 * the guest's own last words, and drop out when the guest has written nothing.
 */
async function withGuestWords(token: string, conversations: ConversationSummary[]) {
  const shown = await Promise.all(
    conversations.slice(0, 6).map(async (chat) => {
      if (chat.lastMessage?.type !== "AUTOMATIC")
        return chat.lastMessage && !chat.lastMessage.mine
          ? { id: chat.id, name: chat.name, words: chat.lastMessage.text }
          : null;
      const { messages } = await messagesApi.messages(token, chat.id);
      const last = messages.findLast((message) => message.from === "them");
      return last ? { id: chat.id, name: chat.name, words: last.text } : null;
    }),
  );
  return shown.filter((chat) => chat !== null).slice(0, 3);
}

export type HostToday = Awaited<ReturnType<typeof loadHostToday>>;

const post = (token: string, path: string) => apiRequest<unknown>(path, token, { method: "POST" });

export const decideBooking = (token: string, id: string, decision: "approve" | "reject") =>
  post(token, `/api/v1/bookings/${id}/${decision}`);

export const decideVisit = (token: string, id: string, decision: "approve" | "reject") =>
  post(token, `/api/v1/visits/provider/${id}/${decision}`);
