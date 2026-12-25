"use client";

import { adminApi } from "@/features/admin/admin.api";
import { Feedback } from "@/features/admin/components/admin-ui";
import { useAdminAction } from "@/features/admin/components/use-admin-data";
import { formatMoney } from "@/features/listings/listing-format";
import { type Listing, type PendingChange } from "@/features/listings/listings.types";
import { useAsk, useConfirm } from "@/shared/ui/confirm/confirm-box";

type Row = { label: string; before: string; after: string };

/** The old and new value of everything the owner changed, apart from photos. */
function changedRows(listing: Listing, change: PendingChange): Row[] {
  const rows: Row[] = [];
  const add = (label: string, before: string, after: string | null) => {
    if (after !== null) rows.push({ label, before, after });
  };
  add(
    "Price",
    formatMoney(listing.price),
    change.price === null ? null : formatMoney(change.price),
  );
  add("Street address", listing.address, change.address);
  add("Area", listing.area ?? "None", change.area);
  add("City", listing.city, change.city);
  add("Latitude", String(listing.latitude ?? "Not set"), change.latitude?.toString() ?? null);
  add("Longitude", String(listing.longitude ?? "Not set"), change.longitude?.toString() ?? null);
  return rows;
}

/** A live home's new price, address and photos, with the choice to approve or turn them down. */
export function ListingChangePanel({ listing, onDone }: { listing: Listing; onDone: () => void }) {
  const action = useAdminAction();
  const confirm = useConfirm();
  const ask = useAsk();
  const change = listing.pendingChange;
  const added = listing.media.filter((item) => item.isPending);
  const removed = listing.media.filter((item) => change?.removedMediaIds.includes(item.id));
  if (!change && added.length === 0) return null;

  async function decide(approve: boolean, reason: string | null) {
    const done = await action.run(
      (token) => adminApi.decideChange(token, listing.id, approve, reason),
      approve ? "The change is now live." : "The change was turned down.",
    );
    if (done) onDone();
  }

  async function approveChange() {
    if (!(await confirm({ title: "Publish these changes?", confirmLabel: "Approve" }))) return;
    await decide(true, null);
  }

  async function rejectChange() {
    const reason = await ask({
      title: "Turn down these changes?",
      message: "The owner is told why. The old version stays live.",
      label: "Reason",
      required: true,
      maxLength: 2000,
      confirmLabel: "Turn down",
      danger: true,
    });
    if (reason !== null) await decide(false, reason);
  }

  const photos = [
    { title: "New photos", items: added },
    { title: "Photos to be removed", items: removed },
  ];

  return (
    <section className="admin-panel admin-panel-accent">
      <h2>Change waiting for approval</h2>
      <dl className="admin-facts">
        {(change ? changedRows(listing, change) : []).map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>
              {row.before} → <strong>{row.after}</strong>
            </dd>
          </div>
        ))}
      </dl>
      {photos
        .filter((group) => group.items.length > 0)
        .map((group) => (
          <div key={group.title}>
            <h3>{group.title}</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {group.items.map((item) =>
                item.fileUrl && item.mediaType === "IMAGE" ? (
                  <a key={item.id} href={item.fileUrl} target="_blank" rel="noopener noreferrer">
                    <img src={item.fileUrl} alt={group.title} width={120} />
                  </a>
                ) : (
                  <a
                    key={item.id}
                    href={item.fileUrl ?? "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open video
                  </a>
                ),
              )}
            </div>
          </div>
        ))}
      <Feedback error={action.error} notice={action.notice} />
      <div className="admin-actions">
        <button
          type="button"
          className="button"
          disabled={action.pending}
          onClick={() => void approveChange()}
        >
          Approve change
        </button>
        <button
          type="button"
          className="button admin-danger"
          disabled={action.pending}
          onClick={() => void rejectChange()}
        >
          Turn down
        </button>
      </div>
    </section>
  );
}
