"use client";

import { useT } from "@/shared/i18n/provider";
import { MESSAGE_STRINGS } from "../messages.strings";

/** Said before anyone books or pays, so both people have agreed to it. */
export function ContactNotice() {
  const { lang } = useT();
  return <p className="muted">{MESSAGE_STRINGS[lang].lockNoticeBooking}</p>;
}
