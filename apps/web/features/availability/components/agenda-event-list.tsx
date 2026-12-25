import Link from "next/link";
import { formatNumber, localeFor } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import type { AgendaEvent } from "../availability.api";

export type BlockEvent = Extract<AgendaEvent, { kind: "BLOCK" }>;

const isPending = (event: AgendaEvent) =>
  event.kind === "BOOKING" && event.status === "PENDING_PROVIDER";

/** The bookings, visits and blocks on the chosen day. */
export function AgendaEventList({
  events,
  listingTitle,
  onRemoveBlock,
}: {
  events: AgendaEvent[];
  listingTitle: (id: string) => string;
  onRemoveBlock: (event: BlockEvent) => void;
}) {
  const { t, lang } = useT();
  const time = (iso: string) =>
    new Intl.DateTimeFormat(localeFor(lang), {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Dhaka",
    }).format(new Date(iso));

  function kindLabel(event: AgendaEvent) {
    if (event.kind === "VISIT") return t("host.cal.visit");
    if (event.kind === "BLOCK") return t("host.cal.block");
    const state = isPending(event) ? t("host.cal.pending") : t("host.cal.confirmed");
    return (
      <>
        {t("host.cal.booking")}
        {` · ${state}`}
      </>
    );
  }

  return (
    <ul className="event-list">
      {events.map((event) => (
        <li key={`${event.kind}-${event.id}`}>
          <span className={`event-kind${isPending(event) ? " event-pending" : ""}`}>
            {kindLabel(event)}
          </span>
          <strong>{listingTitle(event.listingId)}</strong>
          <span>
            {time(event.startAt)} – {time(event.endAt)}
          </span>
          {event.kind === "BOOKING" && (
            <span>
              {event.customerName} ·{" "}
              {t("host.cal.guests", { n: formatNumber(lang, event.guestCount) })}
            </span>
          )}
          {event.kind === "BLOCK" && event.reason && <span>{event.reason}</span>}
          {event.kind === "BOOKING" && (
            <Link href={`/provider/bookings/${event.id}`}>{t("host.cal.open")}</Link>
          )}
          {event.kind === "VISIT" && (
            <Link href={`/provider/visits/${event.id}`}>{t("host.cal.open")}</Link>
          )}
          {event.kind === "BLOCK" && (
            <button type="button" className="link-button" onClick={() => onRemoveBlock(event)}>
              {t("block.remove")}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
