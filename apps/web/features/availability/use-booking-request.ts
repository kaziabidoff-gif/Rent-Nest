import { useAuth } from "@clerk/nextjs";
import { useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";
import { useT } from "@/shared/i18n/provider";
import { postBookingRequest } from "./availability.api";
import type { BookingPeriod } from "./use-booking-selection";

export type SentRequest = { reference: string; total: string };
type Request = {
  listingId: string;
  period: BookingPeriod;
  guests: number;
  extraIds: string[];
  /** Someone else took the time between choosing and sending. */
  onTaken: () => void;
  onSent: (bookingId: string) => void;
};

/** Sends the booking request and keeps its outcome for the panel to show. */
export function useBookingRequest() {
  const { t } = useT();
  const { getToken } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<SentRequest | null>(null);

  async function send({ listingId, period, guests, extraIds, onTaken, onSent }: Request) {
    setSaving(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error(t("avail.sessionExpired"));
      await ensureApiUser(token);
      const { ok, body } = await postBookingRequest(token, {
        listingId,
        startAt: period.startAt,
        endAt: period.endAt,
        guestCount: guests,
        extraChargeIds: extraIds,
      });
      if (!ok) {
        if (body?.error?.code === "BOOKING_PERIOD_UNAVAILABLE") {
          setError(t("avail.justBooked"));
          onTaken();
          return;
        }
        throw new Error(body?.error?.message ?? t("avail.sendFailed"));
      }
      setSent({
        reference: body.data.bookingReference,
        total: `${body.data.currency} ${body.data.totalPrice}`,
      });
      onSent(body.data.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("avail.sendFailed"));
    } finally {
      setSaving(false);
    }
  }

  function dismiss() {
    setSent(null);
    setError("");
  }

  return { saving, error, sent, send, dismiss };
}
