"use client";

import { CheckInForm } from "@/features/experiences/components/check-in-form";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { openAssistant } from "@/features/chatbot/open-assistant";
import { coverImageUrl } from "@/features/listings/listing-format";
import { HostSwitch } from "@/features/shell/host-switch";
import { formatNumber, localeFor } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { Button, ButtonLink } from "@/shared/ui/button/button";
import { useAsk, useConfirm } from "@/shared/ui/confirm/confirm-box";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";
import "@/shared/ui/painted/painted.css";
import { ErrorState, Skeleton } from "@/shared/ui/states/states";
import { seatsApi, type HostSession } from "../../experiences/experiences.api";
import { firstName, nextSession, nightsBetween, seatCounts, sessionDay } from "../host-today";
import { decideBooking, decideVisit, loadHostToday, type HostToday } from "../host-today.api";
import { useHostListings } from "./host-listings";
import "./host-today.css";

const DHAKA = "Asia/Dhaka";

function useToday() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [data, setData] = useState<HostToday | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) throw new Error("Signed out");
      setData(await loadHostToday(token));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [getToken]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state updates follow the request
    if (isLoaded && isSignedIn) void load();
  }, [isLoaded, isSignedIn, load]);
  return { data, failed, load };
}

/** The host's home: who arrives, what needs an answer, money this month and unread messages. */
export function HostTodayScreen() {
  const { data, failed, load } = useToday();
  const { t, lang } = useT();
  const { getToken } = useAuth();
  const ask = useAsk();
  const confirm = useConfirm();
  const { listings } = useHostListings();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const locale = localeFor(lang);
  // English dates read "25 December" and times "4:00 PM", as drawn.
  const date = (value: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(lang === "en" ? "en-GB" : locale, { timeZone: DHAKA, ...options })
      .format(new Date(value))
      .replace(/^(\w+), /, "$1 ");
  const time = (value: string) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: DHAKA,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(value));
  const month = (value: string) => date(value, { month: "long" });
  /** The month is written once when both ends share it: "26 to 28 December". */
  const firstDay = (from: string, to: string) =>
    month(from) === month(to)
      ? date(from, { day: "numeric" })
      : date(from, { day: "numeric", month: "long" });
  const taka = (value: number | string) => `৳${formatNumber(lang, Number(value))}`;

  async function act(work: (token: string) => Promise<unknown>) {
    setBusy(true);
    setNote("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      await work(token);
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : t("state.error"));
    }
    await load();
    setBusy(false);
  }

  async function checkIn(session: HostSession, name: string) {
    const code = await ask({
      title: t("host.today.codeTitle", { name }),
      label: t("host.today.codeLabel"),
      required: true,
      confirmLabel: t("host.today.checkIn"),
    });
    if (!code) return;
    await act(async (token) => {
      const answer = await seatsApi.checkIn(token, code, session.id);
      if (answer.result === "LET_IN") setNote(t("host.today.letIn", { name: answer.guest.name }));
      else if (answer.result === "ALREADY_USED") setNote(t("host.today.codeUsed"));
      else if (answer.result === "WRONG_SESSION") setNote(t("host.today.codeEarly"));
      else setNote(t("host.today.codeInvalid"));
    });
  }

  async function cancel(session: HostSession) {
    const reason = await ask({
      title: t("host.today.cancelTitle"),
      label: t("host.today.cancelLabel"),
      required: true,
      confirmLabel: t("host.today.cancelConfirm"),
    });
    if (reason) await act((token) => seatsApi.cancelSession(token, session.id, reason));
  }

  async function decline(name: string, work: (token: string) => Promise<unknown>) {
    const sure = await confirm({
      title: t("host.today.declineTitle"),
      message: t("host.today.declineBody", { name }),
      confirmLabel: t("host.today.decline"),
      danger: true,
    });
    if (sure) await act(work);
  }

  const session = data ? nextSession(data.sessions) : null;
  const day = session ? sessionDay(session.startAt) : null;
  // "আজ বিকেল ৫:০০টায়" already says the evening, so it takes the clock without AM or PM.
  const clock = (value: string) =>
    lang === "bn" && day === "tonight" ? time(value).replace(/\s*[AP]M$/i, "") : time(value);
  const heading = session
    ? t(`host.today.${day ?? "later"}`, {
        time: clock(session.startAt),
        day: date(session.startAt, { weekday: "long", day: "numeric", month: "long" }),
      })
    : t("host.today.title");
  const cover = coverImageUrl(
    listings.find((listing) => listing.id === session?.listing.id)?.media ?? [],
  );
  const counts = session && seatCounts(session);
  const nothingWaiting = data && !data.requests.length && !data.visits.length;

  return (
    <main className="host-today">
      <div className="host-today-top">
        <HostSwitch />
        <Button onClick={() => openAssistant()}>
          <SymbolIcon name="assistant" size={20} />
          {t("ask.ai")}
        </Button>
      </div>
      <h1>{heading}</h1>
      {failed && <ErrorState onRetry={() => void load()} />}
      {!data && !failed && <Skeleton height={240} />}
      {note && (
        <p className="host-today-note" role="status">
          {note}
        </p>
      )}
      {data && (
        <div className="host-today-columns">
          <div className="host-today-main">
            {!session && <p className="host-today-empty">{t("host.today.none")}</p>}
            {session && counts && (
              <>
                <section className="host-session-card">
                  <div className="host-session-about">
                    {cover ? (
                      <img src={cover} alt="" />
                    ) : (
                      <span className="host-session-nophoto">
                        <SymbolIcon name="experience" size={34} />
                      </span>
                    )}
                    <div>
                      <h2>{session.listing.title}</h2>
                      <p>
                        {t("host.today.guestsHere", {
                          arrived: formatNumber(lang, counts.arrived),
                          total: formatNumber(lang, counts.total),
                          open: formatNumber(lang, counts.open),
                        })}
                      </p>
                      <button
                        type="button"
                        className="host-cancel host-cancel-wide"
                        onClick={() => void cancel(session)}
                      >
                        {t("host.today.cancel")}
                      </button>
                    </div>
                  </div>
                  <ul className="host-guests">
                    <li className="host-guests-head" aria-hidden="true">
                      <span>{t("host.today.guest")}</span>
                      <span>{t("host.today.booking")}</span>
                    </li>
                    {session.guests.map((guest) => (
                      <li key={guest.bookingId}>
                        <b>{firstName(guest.name)}</b>
                        <span>
                          {t(guest.guestCount === 1 ? "host.today.seat" : "host.today.seats", {
                            n: formatNumber(lang, guest.guestCount),
                          })}
                        </span>
                        <Button
                          variant={guest.checkedInAt ? "secondary" : "primary"}
                          disabled={busy || Boolean(guest.checkedInAt)}
                          onClick={() => void checkIn(session, firstName(guest.name))}
                        >
                          {t(guest.checkedInAt ? "host.today.here" : "host.today.checkIn")}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
                <button
                  type="button"
                  className="host-cancel host-cancel-phone"
                  onClick={() => void cancel(session)}
                >
                  {t("host.today.cancel")}
                </button>
              </>
            )}

            <CheckInForm onLetIn={() => void load()} />

            <h2 className="host-today-section">{t("host.today.waiting")}</h2>
            {nothingWaiting && <p className="host-today-empty">{t("host.today.nothing")}</p>}
            {data.requests.map((booking) => {
              const name = booking.customer.firstName;
              const nights = nightsBetween(booking.startAt, booking.endAt);
              const day = { day: "numeric", month: "long" } as const;
              const detail =
                nights === 0
                  ? t("host.today.hours", {
                      from: `${date(booking.startAt, day)}, ${time(booking.startAt)}`,
                      to: time(booking.endAt),
                      price: taka(booking.totalPrice),
                    })
                  : t(nights === 1 ? "host.today.night" : "host.today.nights", {
                      from: firstDay(booking.startAt, booking.endAt),
                      to: date(booking.endAt, day),
                      nights: formatNumber(lang, nights),
                      price: taka(booking.totalPrice),
                    });
              return (
                <div className="host-request" key={booking.id}>
                  <div>
                    <b>{t("host.today.wants", { name, title: booking.listing.title })}</b>
                    <p>{detail}</p>
                  </div>
                  <div className="host-request-actions">
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        void decline(name, (token) => decideBooking(token, booking.id, "reject"))
                      }
                    >
                      {t("host.today.decline")}
                    </Button>
                    <Button
                      disabled={busy}
                      onClick={() =>
                        void act((token) => decideBooking(token, booking.id, "approve"))
                      }
                    >
                      {t("host.today.accept")}
                    </Button>
                  </div>
                </div>
              );
            })}
            {data.visits.map((visit) => {
              const name = visit.customer.firstName;
              const when = `${date(visit.scheduledAt, { weekday: "long", day: "numeric", month: "long" })}, ${time(visit.scheduledAt)}.`;
              return (
                <div className="host-request" key={visit.id}>
                  <div>
                    <b>
                      {t("host.today.wantsVisit", { name, title: visit.inquiry.listing.title })}
                    </b>
                    <p>
                      {when} {visit.notes}
                    </p>
                  </div>
                  {visit.status === "REQUESTED" ? (
                    <div className="host-request-actions is-visit">
                      <Link className="host-suggest" href={`/provider/visits/${visit.id}`}>
                        {t("host.today.suggest")}
                      </Link>
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          void decline(name, (token) => decideVisit(token, visit.id, "reject"))
                        }
                      >
                        {t("host.today.decline")}
                      </Button>
                      <Button
                        disabled={busy}
                        onClick={() => void act((token) => decideVisit(token, visit.id, "approve"))}
                      >
                        {t("host.today.accept")}
                      </Button>
                    </div>
                  ) : (
                    <div className="host-request-actions">
                      <ButtonLink variant="secondary" href={`/provider/visits/${visit.id}`}>
                        {t("host.today.answer")}
                      </ButtonLink>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <aside className="host-today-side">
            <div className="host-earned">
              <span>
                {t("host.today.earned", {
                  month: date(new Date().toISOString(), { month: "long" }),
                })}
              </span>
              <b>{taka(data.earnings.earningsThisMonth)}</b>
            </div>
            <h2 className="host-today-section">{t("host.today.messages")}</h2>
            {!data.conversations.length && (
              <p className="host-today-empty">{t("host.today.noMessages")}</p>
            )}
            {data.conversations.map((chat) => (
              <Link className="host-message" key={chat.id} href={`/host/inbox/${chat.id}?draft=1`}>
                <b>{firstName(chat.name)}</b>
                <span>{chat.words}</span>
                <em>{t("host.today.draft")}</em>
              </Link>
            ))}
          </aside>
        </div>
      )}

      <nav className="host-more" aria-label={t("host.today.more")}>
        <Link href="/host/bookings">{t("host.today.allBookings")}</Link>
        <Link href="/host/experiences/guests">{t("host.today.sessions")}</Link>
        <Link href="/host/visits">{t("tab.visits")}</Link>
        <Link href="/host/inquiries">{t("tab.inquiries")}</Link>
        <Link href="/notifications">{t("nav.notifications")}</Link>
        <Link href="/host/profile">{t("account.hostStatus")}</Link>
      </nav>
    </main>
  );
}
