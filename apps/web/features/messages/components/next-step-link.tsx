"use client";

import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import { MESSAGE_STRINGS } from "../messages.strings";
import type { ConversationDetail } from "../messages.types";

/** The one thing this person can do next about the listing. */
export function NextStepLink({
  detail,
  className,
}: {
  detail: ConversationDetail;
  className: string;
}) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];
  const step = detail.nextStep;
  if (!step) return null;

  const listing = `/listings/${detail.listing.id}`;
  const [label, href] = (() => {
    switch (step.kind) {
      case "REQUEST_VISIT":
        return [s.requestVisit, listing];
      case "SEE_VISIT":
        return [s.seeVisit, "/dashboard/visits"];
      case "BOOK":
        return [s.book, listing];
      case "PAY":
        return [s.pay, `/bookings/${step.bookingId}`];
      case "SEE_TICKET":
        return [s.seeTicket, `/bookings/${step.bookingId}`];
      case "SEE_BOOKING":
        return [s.seeBooking, `/bookings/${step.bookingId}`];
      case "SEE_SESSION":
        return [s.seeGuests, "/host/experiences/guests"];
      case "ANSWER_REQUEST":
        return [s.answer, step.about === "visit" ? "/host/visits" : "/host/bookings"];
    }
  })();

  return (
    <Link className={className} href={href}>
      {label}
    </Link>
  );
}
