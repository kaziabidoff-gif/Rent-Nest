"use client";

import { useAsk } from "@/shared/ui/confirm/confirm-box";
import { formatDate } from "@/features/admin/admin.api";
import { Feedback, LoadState, PageHead } from "@/features/admin/components/admin-ui";
import { useAdminAction, useAdminData } from "@/features/admin/components/use-admin-data";
import { refundsAdminApi, type Refund } from "../refunds-admin.api";
import { TestModeNote } from "./test-mode-note";

/** Money owed back to guests. It is sent by hand, then marked here. */
export function AdminRefunds() {
  const refunds = useAdminData("refunds", refundsAdminApi.list);
  const action = useAdminAction();
  const ask = useAsk();

  async function mark(refund: Refund) {
    const note = await ask({
      title: "Mark as refunded",
      label: `How was ${refund.currency} ${refund.amount} sent back to ${refund.guest.name}?`,
      required: true,
      confirmLabel: "Mark as refunded",
    });
    if (!note) return;
    await action.run(
      (token) => refundsAdminApi.markRefunded(token, refund.id, note),
      "Marked as refunded.",
    );
    refunds.reload();
  }

  return (
    <>
      <PageHead eyebrow="Payments" title="Refunds" />
      <TestModeNote />
      <Feedback error={action.error} notice={action.notice} />
      <LoadState
        loading={refunds.loading}
        error={refunds.error}
        empty={!refunds.data?.length}
        emptyText="No refunds."
        onRetry={refunds.reload}
      >
        <ul>
          {refunds.data?.map((refund) => (
            <li key={refund.id}>
              <strong>
                {refund.currency} {refund.amount}
              </strong>{" "}
              to {refund.guest.name} ({refund.guest.email})
              <p>
                {refund.listingTitle} · {refund.bookingReference} · {formatDate(refund.createdAt)}
                <br />
                Why: {refund.reason}
                {refund.bankTransactionId && (
                  <>
                    <br />
                    Bank reference: {refund.bankTransactionId}
                  </>
                )}
              </p>
              {refund.status === "PENDING" ? (
                <button
                  type="button"
                  className="button"
                  disabled={action.pending}
                  onClick={() => void mark(refund)}
                >
                  Mark as refunded
                </button>
              ) : (
                <p className="muted">
                  Refunded by {refund.processedBy} on{" "}
                  {refund.processedAt && formatDate(refund.processedAt)}: {refund.note}
                </p>
              )}
            </li>
          ))}
        </ul>
      </LoadState>
    </>
  );
}
