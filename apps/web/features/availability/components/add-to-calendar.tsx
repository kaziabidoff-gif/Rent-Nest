"use client";

import { useAuth } from "@clerk/nextjs";
import { useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { availabilityApi } from "../availability.api";
import { googleCalendarUrl } from "../calendar-math";

type Props = {
  booking: {
    id: string;
    bookingReference: string;
    startAt: string;
    endAt: string;
    listing: { title: string; city: string; area: string | null };
  };
};

/** Google "add event" link (no sign-in needed) plus an .ics download that works with Apple, Outlook and others. */
export function AddToCalendar({ booking }: Props) {
  const { t } = useT();
  const { getToken } = useAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const location = [booking.listing.area, booking.listing.city].filter(Boolean).join(", ");

  async function download() {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error();
      const url = URL.createObjectURL(await availabilityApi.icsFile(token, booking.id));
      const link = document.createElement("a");
      link.href = url;
      link.download = `rent-nest-${booking.bookingReference}.ics`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(t("avail.cal.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="add-cal" role="group" aria-label={t("avail.cal.add")}>
      <a
        className="button secondary"
        target="_blank"
        rel="noopener noreferrer"
        href={googleCalendarUrl({
          title: `${booking.listing.title} (Rent & Nest)`,
          startAt: booking.startAt,
          endAt: booking.endAt,
          details: `Booking ${booking.bookingReference}`,
          location,
        })}
      >
        {t("avail.cal.google")}
      </a>
      <button type="button" className="button secondary" onClick={download} disabled={busy}>
        {t("avail.cal.ics")}
      </button>
      {error && (
        <p role="alert" className="avail-error">
          {error}
        </p>
      )}
    </div>
  );
}
