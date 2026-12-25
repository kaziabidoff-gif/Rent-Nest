"use client";

import { Icon } from "@/shared/ui/icons/icon";
import { useT } from "@/shared/i18n/provider";
import "../experiences.css";
import "@/features/payments/payments.css";

/** Shown once a booking is confirmed; the public page only names the area. */
export function MeetingPlace({ place }: { place: { address: string; meetingPoint: string } }) {
  const { t } = useT();
  return (
    <section className="booking-box">
      <h2>
        <Icon name="pin" size={18} /> {t("hold.where")}
      </h2>
      <p>
        <strong>{place.meetingPoint}</strong>
      </p>
      <p>{place.address}</p>
    </section>
  );
}
