import { apiRequest } from "@/shared/api/client";

export type ChatReport = {
  id: string;
  conversationId: string;
  listingTitle: string;
  reporter: string;
  reason: string;
  createdAt: string;
};
export type RepeatSender = {
  userId: string;
  name: string;
  email: string;
  hiddenToday: number;
  misconductThisWeek: number;
  kinds: string[];
};
export type ReportedChat = {
  listingTitle: string;
  guest: string;
  host: string;
  messages: { id: string; sender: string; text: string; createdAt: string }[];
};

const BASE = "/api/v1/admin/conversations";

export const messagesAdminApi = {
  reports: (token: string) => apiRequest<ChatReport[]>(`${BASE}/reports`, token),
  repeatSenders: (token: string) => apiRequest<RepeatSender[]>(`${BASE}/repeat-senders`, token),
  read: (token: string, conversationId: string) =>
    apiRequest<ReportedChat>(`${BASE}/${encodeURIComponent(conversationId)}`, token),
  close: (token: string, reportId: string) =>
    apiRequest(`${BASE}/reports/${encodeURIComponent(reportId)}`, token, { method: "PATCH" }),
};
