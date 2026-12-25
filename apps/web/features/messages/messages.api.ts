import { API_BASE_URL, ApiError, apiRequest, jsonBody } from "@/shared/api/client";
import type {
  ChatMessage,
  ConversationDetail,
  ConversationSummary,
  SavedReply,
  SentResult,
  Side,
} from "./messages.types";

const BASE = "/api/v1/conversations";
const one = (id: string) => `${BASE}/${encodeURIComponent(id)}`;
const post = (path: string, token: string, body?: unknown) =>
  apiRequest<unknown>(path, token, {
    method: "POST",
    ...(body === undefined ? {} : { body: jsonBody(body) }),
  });

export const messagesApi = {
  list(token: string, side: Side, unreadOnly: boolean, search: string) {
    const query = new URLSearchParams({ side });
    if (unreadOnly) query.set("unread", "1");
    if (search) query.set("q", search);
    return apiRequest<ConversationSummary[]>(`${BASE}?${query}`, token);
  },
  unreadCounts: (token: string) =>
    apiRequest<{ guest: number; host: number; total: number }>(`${BASE}/unread-count`, token),
  get: (token: string, id: string) => apiRequest<ConversationDetail>(one(id), token),
  messages: (token: string, id: string) =>
    apiRequest<{ otherReadAt: string | null; messages: ChatMessage[] }>(
      `${one(id)}/messages`,
      token,
    ),
  start: (token: string, listingId: string, text: string, clientKey: string) =>
    post(BASE, token, { listingId, text, clientKey }) as Promise<
      SentResult & { conversationId: string }
    >,
  send: (token: string, id: string, text: string, clientKey: string) =>
    post(`${one(id)}/messages`, token, { text, clientKey }) as Promise<SentResult>,
  async sendPhoto(token: string, id: string, file: File, clientKey: string) {
    // The shared client always sends JSON, and a photo goes as the file itself.
    const response = await fetch(`${API_BASE_URL}${one(id)}/photos`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": file.type,
        "Idempotency-Key": clientKey,
      },
      body: file,
    });
    if (response.ok) return;
    const body = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    throw new ApiError(
      response.status,
      body?.error?.code ?? "REQUEST_FAILED",
      body?.error?.message ?? "The photo could not be sent.",
    );
  },
  markRead: (token: string, id: string) => post(`${one(id)}/read`, token),
  askToShare: (token: string, id: string, phone: string) =>
    post(`${one(id)}/contact-share`, token, { phone }),
  answerShare: (token: string, id: string, accept: boolean, phone: string) =>
    post(`${one(id)}/contact-share/answer`, token, { accept, phone }),
  report: (token: string, id: string, reason: string) =>
    post(`${one(id)}/reports`, token, { reason }),
  setBlocked: (token: string, id: string, blocked: boolean) =>
    apiRequest(`${one(id)}/block`, token, { method: blocked ? "POST" : "DELETE" }),
  suggestReply: (token: string, id: string) =>
    post(`${one(id)}/reply-suggestion`, token) as Promise<{ text: string }>,
  savedReplies: (token: string) => apiRequest<SavedReply[]>(`${BASE}/saved-replies`, token),
  saveReply: (token: string, text: string) => post(`${BASE}/saved-replies`, token, { text }),
  deleteReply: (token: string, replyId: string) =>
    apiRequest(`${BASE}/saved-replies/${encodeURIComponent(replyId)}`, token, {
      method: "DELETE",
    }),
  messageGuests: (token: string, sessionId: string, text: string, clientKey: string) =>
    post(`/api/v1/provider/sessions/${encodeURIComponent(sessionId)}/messages`, token, {
      text,
      clientKey,
    }) as Promise<{ sent: number; guests: number }>,
};
