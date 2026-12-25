// Feature 4: Notifications, Calendar & Reminders (Maisha)
import { apiRequest, jsonBody } from "../../shared/api/client";
import type {
  CreateReminderInput,
  CreateReminderResponse,
  NotificationsResponse,
  RemindersResponse,
} from "./feature4-notifications-types";

const path = (id: string) => encodeURIComponent(id);

/** Every call needs the Clerk session token; the API only ever returns or changes the caller's own records. */
export const feature4Api = {
  list: (token: string) => apiRequest<NotificationsResponse>("/api/notifications", token),
  markRead: (token: string, id: string) =>
    apiRequest<{ id: string }>(`/api/notifications/${path(id)}/read`, token, { method: "PATCH" }),
  markAllRead: (token: string) =>
    apiRequest<{ updated: number }>("/api/notifications/read-all", token, { method: "POST" }),
  reminders: (token: string) => apiRequest<RemindersResponse>("/api/reminders", token),
  createReminder: (token: string, input: CreateReminderInput) =>
    apiRequest<CreateReminderResponse>("/api/reminders", token, {
      method: "POST",
      body: jsonBody(input),
    }),
  deleteReminder: (token: string, id: string) =>
    apiRequest<{ id: string }>(`/api/reminders/${path(id)}`, token, { method: "DELETE" }),
  sendTestEmail: (token: string, id: string) =>
    apiRequest<{ sent: true }>(`/api/reminders/${path(id)}/send-email`, token, { method: "POST" }),
};
