"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { messagesApi } from "../messages.api";
import { dayAndTime, longDate } from "../messages.format";
import { MESSAGE_STRINGS } from "../messages.strings";
import type { Conversation } from "../use-conversation";
import { ContactShare } from "./contact-share";
import { NextStepLink } from "./next-step-link";

function SafetyActions({ chat }: { chat: Conversation }) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];
  const detail = chat.detail!;
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [reason, setReason] = useState("");

  async function report(event: FormEvent) {
    event.preventDefault();
    if (await chat.act((token) => messagesApi.report(token, detail.id, reason))) {
      setReported(true);
      setReporting(false);
    }
  }

  return (
    <div className="chat-safety">
      {reported ? (
        <p role="status">{s.reported}</p>
      ) : (
        <button type="button" className="link-button" onClick={() => setReporting(!reporting)}>
          {s.report}
        </button>
      )}
      {reporting && (
        <form onSubmit={report}>
          <label>
            {s.reportLabel}
            <textarea
              required
              minLength={5}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <button type="submit" className="button secondary">
            {s.reportSend}
          </button>
        </form>
      )}
      <button
        type="button"
        className="link-button"
        onClick={() =>
          void chat.act((token) => messagesApi.setBlocked(token, detail.id, !detail.blockedByMe))
        }
      >
        {detail.blockedByMe ? s.unblock : `${s.block} ${detail.other.name}`}
      </button>
      <small className="muted">{s.blockHint}</small>
    </div>
  );
}

export function ChatSidePanel({ chat, open }: { chat: Conversation; open: boolean }) {
  const { lang } = useT();
  const s = MESSAGE_STRINGS[lang];
  const { detail } = chat;
  if (!detail) return null;
  const { listing, booking } = detail;
  const price = `৳${formatNumber(lang, listing.price)}`;

  return (
    <aside className={`chat-side panel${open ? " is-open" : ""}`} aria-label={s.details}>
      {listing.photoUrl && <img className="chat-side-photo" src={listing.photoUrl} alt="" />}
      <h3>
        <Link href={`/listings/${listing.id}`}>{listing.title}</Link>
      </h3>
      <p className="muted">
        {listing.availableFrom && `${s.freeFrom} ${longDate(lang, listing.availableFrom)}. `}
        {price} {listing.listingType === "LONG_TERM" && s.perMonth}
      </p>
      {booking && (
        <p>
          {formatNumber(lang, booking.guestCount)} {s.seats}, {dayAndTime(lang, booking.startAt)}
        </p>
      )}
      <NextStepLink detail={detail} className="button" />
      <ContactShare chat={chat} />
      {detail.similarHomes.length > 0 && (
        <div className="chat-card">
          <p>{s.similar}</p>
          <ul>
            {detail.similarHomes.map((home) => (
              <li key={home.id}>
                <Link href={`/listings/${home.id}`}>
                  {home.title} · ৳{formatNumber(lang, home.price)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <SafetyActions chat={chat} />
    </aside>
  );
}
