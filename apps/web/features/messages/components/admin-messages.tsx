"use client";

import { useState } from "react";
import { Feedback, LoadState, PageHead } from "@/features/admin/components/admin-ui";
import { useAdminAction, useAdminData } from "@/features/admin/components/use-admin-data";
import { formatDate } from "@/features/admin/admin.api";
import { messagesAdminApi, type ReportedChat } from "../messages-admin.api";

/** Reported chats, and people who keep trying to get around the app. */
export function AdminMessages() {
  const reports = useAdminData("chat-reports", messagesAdminApi.reports);
  const senders = useAdminData("chat-senders", messagesAdminApi.repeatSenders);
  const action = useAdminAction();
  const [chat, setChat] = useState<ReportedChat | null>(null);

  async function read(conversationId: string) {
    const result = await action.run((token) => messagesAdminApi.read(token, conversationId));
    setChat(result ?? null);
  }

  async function close(reportId: string) {
    await action.run((token) => messagesAdminApi.close(token, reportId), "Report closed.");
    setChat(null);
    reports.reload();
  }

  return (
    <>
      <PageHead eyebrow="Safety" title="Chat safety" />
      <Feedback error={action.error} notice={action.notice} />

      <h2>Reported chats</h2>
      <p>You can read a chat only while it is reported. Each reading is saved in the audit log.</p>
      <LoadState
        loading={reports.loading}
        error={reports.error}
        empty={!reports.data?.length}
        emptyText="No open reports."
        onRetry={reports.reload}
      >
        <ul>
          {reports.data?.map((report) => (
            <li key={report.id}>
              <strong>{report.listingTitle}</strong> · reported by {report.reporter} on{" "}
              {formatDate(report.createdAt)}
              <p>{report.reason}</p>
              <button
                type="button"
                className="admin-link-button"
                disabled={action.pending}
                onClick={() => void read(report.conversationId)}
              >
                Read the chat
              </button>{" "}
              <button
                type="button"
                className="admin-link-button"
                disabled={action.pending}
                onClick={() => void close(report.id)}
              >
                Close the report
              </button>
            </li>
          ))}
        </ul>
      </LoadState>

      {chat && (
        <section aria-label="Reported chat">
          <h3>
            {chat.guest} and {chat.host} · {chat.listingTitle}
          </h3>
          <ol>
            {chat.messages.map((message) => (
              <li key={message.id}>
                <strong>{message.sender}:</strong> {message.text}
              </li>
            ))}
          </ol>
        </section>
      )}

      <h2>Repeat cases</h2>
      <p>
        More than 5 hidden contact details in a day, or 3 or more attempts to get around the app in
        a week. Found by fixed rules, which can be wrong. The messages themselves are not shown.
      </p>
      <LoadState
        loading={senders.loading}
        error={senders.error}
        empty={!senders.data?.length}
        emptyText="Nobody is over the limit."
        onRetry={senders.reload}
      >
        <table className="admin-table">
          <thead>
            <tr>
              <th>Person</th>
              <th>Hidden today</th>
              <th>Attempts this week</th>
              <th>Kinds</th>
            </tr>
          </thead>
          <tbody>
            {senders.data?.map((sender) => (
              <tr key={sender.userId}>
                <td>
                  {sender.name}
                  <br />
                  <small>{sender.email}</small>
                </td>
                <td>{sender.hiddenToday}</td>
                <td>{sender.misconductThisWeek}</td>
                <td>
                  {sender.kinds.map((kind) => kind.toLowerCase().replaceAll("_", " ")).join(", ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </LoadState>
    </>
  );
}
