// Feature 4: Notifications, Calendar & Reminders (Maisha)
"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  dateKeyOf,
  monthOf,
  todayKey,
  type DateKey,
  type MonthKey,
} from "../availability/calendar-math";
import { localeFor } from "../../shared/i18n";
import { useT } from "../../shared/i18n/provider";
import { Icon, type IconName } from "../../shared/ui/icons/icon";
import { feature4Api } from "./feature4-notifications-api";
import { FEATURE4_STRINGS, feature4ErrorText, fill } from "./feature4-notifications-strings";
import {
  REMINDER_TYPES,
  type Reminder,
  type RemindersResponse,
  type ReminderType,
  type ScheduleItem,
} from "./feature4-notifications-types";
import { Feature4RemindersCalendar } from "./feature4-reminders-calendar";
import { suggestReminderTime, toDhakaIso } from "./feature4-reminders-dates";
import "./feature4-notifications.css";

type Form = {
  type: ReminderType;
  title: string;
  date: string;
  time: string;
  notes: string;
  emailEnabled: boolean;
};
type Loaded = { ownerId: string; data?: RemindersResponse; error?: string };
type Message = { text: string; bad?: boolean };

const EMPTY_FORM: Form = {
  type: "CUSTOM",
  title: "",
  date: "",
  time: "09:00",
  notes: "",
  emailEnabled: false,
};
const ICONS: Record<ReminderType, IconName> = {
  VISIT: "calendar",
  BOOKING: "ticket",
  RENT_DUE: "wallet",
  CUSTOM: "bell",
};

/** Rent has no page of its own yet, so it has no link. */
function detailsHref(item: ScheduleItem) {
  const area = item.type === "VISIT" ? "visits" : item.type === "BOOKING" ? "bookings" : null;
  return area && `${item.viewer === "host" ? "/provider" : ""}/${area}/${item.id}`;
}

export function Feature4RemindersPanel() {
  const { lang } = useT();
  const s = FEATURE4_STRINGS[lang];
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [version, setVersion] = useState(0);
  const [month, setMonth] = useState<MonthKey>(() => monthOf(todayKey()));
  const [day, setDay] = useState<DateKey | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [message, setMessage] = useState<Message | null>(null);
  // Which action is running: "save", or the reminder it belongs to.
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const titleInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        const data = token ? await feature4Api.reminders(token) : undefined;
        if (!cancelled)
          setLoaded({ ownerId: userId, data, error: data ? undefined : s.sessionExpired });
      } catch (error) {
        if (!cancelled) setLoaded({ ownerId: userId, error: feature4ErrorText(s, error) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, userId, getToken, version, s]);

  async function act(key: string, action: (token: string) => Promise<Message>) {
    setBusy(key);
    setMessage(null);
    try {
      const token = await getToken();
      setMessage(token ? await action(token) : { text: s.sessionExpired, bad: true });
      setVersion((value) => value + 1);
    } catch (error) {
      setMessage({ text: feature4ErrorText(s, error), bad: true });
    } finally {
      setBusy(null);
      setConfirming(null);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) {
      setMessage({ text: s.needTitle, bad: true });
      return;
    }
    const remindAt = toDhakaIso(form.date, form.time);
    if (!(new Date(remindAt).getTime() > Date.now())) {
      setMessage({ text: s.needFuture, bad: true });
      return;
    }
    void act("save", async (token) => {
      const { email } = await feature4Api.createReminder(token, {
        type: form.type,
        title,
        notes: form.notes.trim() || undefined,
        remindAt,
        emailEnabled: form.emailEnabled,
      });
      setForm({ ...EMPTY_FORM, emailEnabled: form.emailEnabled });
      if (email.status === "failed")
        return {
          text: `${s.createdEmailFailed} ${s.errors[email.code ?? ""] ?? email.message ?? ""}`.trim(),
          bad: true,
        };
      return { text: email.status === "sent" ? s.createdEmailed : s.created };
    });
  }

  function prefill(item: ScheduleItem) {
    setForm((current) => ({
      ...current,
      type: item.type,
      title: `${s.types[item.type]}: ${item.title}`.slice(0, 120),
      date: "",
      ...suggestReminderTime(item),
    }));
    setMessage({ text: s.filled });
    titleInput.current?.focus();
  }

  const locale = localeFor(lang);
  const when = (value: string, allDay = false) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      ...(allDay ? {} : { timeStyle: "short" }),
      timeZone: "Asia/Dhaka",
    }).format(new Date(value));
  const dayLabel = (key: DateKey) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(
      new Date(`${key}T00:00:00Z`),
    );
  const onDay = (value: string) => !day || dateKeyOf(new Date(value)) === day;

  const current = loaded?.ownerId === userId ? loaded : null;
  if (!current) return <p role="status">{s.loading}</p>;
  if (!current.data) {
    return (
      <section className="f4-panel">
        <h2>{s.title}</h2>
        <p className="f4-message is-error" role="alert">
          {current.error}
        </p>
        <button
          type="button"
          className="button secondary f4-retry"
          onClick={() => {
            setLoaded(null);
            setVersion((value) => value + 1);
          }}
        >
          {s.retry}
        </button>
      </section>
    );
  }

  const { reminders, upcoming, email } = current.data;
  const counts: Record<DateKey, number> = {};
  for (const at of [
    ...upcoming.map((item) => item.at),
    ...reminders.map((item) => item.remindAt),
  ]) {
    const key = dateKeyOf(new Date(at));
    counts[key] = (counts[key] ?? 0) + 1;
  }
  const schedule = upcoming.filter((item) => onDay(item.at));
  // The API marks a reminder as notified within a minute of its time.
  const active = reminders.filter((item) => !item.notifiedAt && onDay(item.remindAt));
  const past = reminders.filter((item) => item.notifiedAt && onDay(item.remindAt)).reverse();

  const reminderRow = (item: Reminder) => (
    <li key={item.id} className="f4-row">
      <span className="f4-row-icon">
        <Icon name={ICONS[item.type]} />
      </span>
      <div className="f4-row-body">
        <p className="f4-row-title">{item.title}</p>
        <p className="f4-muted">
          <time dateTime={item.remindAt}>{when(item.remindAt)}</time> ·{" "}
          {item.emailEnabled ? s.withEmail : s.inApp}
          {item.notifiedAt ? ` · ${s.due}` : ""}
        </p>
        {item.notes && <p className="f4-row-notes">{item.notes}</p>}
        {confirming === item.id ? (
          <div className="f4-actions" role="group" aria-label={s.removeConfirm}>
            <span>{s.removeConfirm}</span>
            <button
              type="button"
              className="f4-link is-danger"
              autoFocus
              disabled={busy === item.id}
              onClick={() =>
                act(item.id, async (token) => {
                  await feature4Api.deleteReminder(token, item.id);
                  return { text: s.deleted };
                })
              }
            >
              {s.removeYes}
            </button>
            <button type="button" className="f4-link" onClick={() => setConfirming(null)}>
              {s.removeNo}
            </button>
          </div>
        ) : (
          <div className="f4-actions">
            <button
              type="button"
              className="f4-link"
              disabled={busy !== null || !email.configured}
              aria-label={`${s.testEmail}: ${item.title}`}
              onClick={() =>
                act(item.id, async (token) => {
                  await feature4Api.sendTestEmail(token, item.id);
                  return { text: s.testSent };
                })
              }
            >
              {busy === item.id ? s.sending : s.testEmail}
            </button>
            <button
              type="button"
              className="f4-link is-danger"
              disabled={busy !== null}
              aria-label={`${s.remove}: ${item.title}`}
              onClick={() => setConfirming(item.id)}
            >
              {s.remove}
            </button>
          </div>
        )}
      </div>
    </li>
  );

  return (
    <div className="f4-panel">
      <header>
        <h2>{s.title}</h2>
        <p className="f4-muted">{s.intro}</p>
      </header>
      {!email.configured && <p className="f4-message">{s.emailOff}</p>}
      <div role="status" aria-live="polite">
        {message && (
          <p className={`f4-message${message.bad ? " is-error" : " is-good"}`}>{message.text}</p>
        )}
      </div>

      <div className="f4-columns">
        <Feature4RemindersCalendar
          month={month}
          onMonthChange={setMonth}
          counts={counts}
          selected={day}
          onSelect={(date) => {
            setDay(date);
            if (date && date >= todayKey()) setForm((value) => ({ ...value, date }));
          }}
        />

        <form
          className="f4-card f4-form"
          onSubmit={save}
          noValidate
          aria-labelledby="f4-form-title"
        >
          <h3 id="f4-form-title">{s.newReminder}</h3>
          <label>
            {s.what}
            <input
              ref={titleInput}
              value={form.title}
              maxLength={120}
              required
              placeholder={s.whatHint}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
          </label>
          <label>
            {s.type}
            <select
              value={form.type}
              onChange={(event) => setForm({ ...form, type: event.target.value as ReminderType })}
            >
              {REMINDER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {s.types[type]}
                </option>
              ))}
            </select>
          </label>
          <div className="f4-form-pair">
            <label>
              {s.date}
              <input
                type="date"
                value={form.date}
                min={todayKey()}
                required
                onChange={(event) => setForm({ ...form, date: event.target.value })}
              />
            </label>
            <label>
              {s.time}
              <input
                type="time"
                value={form.time}
                required
                onChange={(event) => setForm({ ...form, time: event.target.value })}
              />
            </label>
          </div>
          <label>
            {s.notes}
            <textarea
              rows={2}
              value={form.notes}
              maxLength={500}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </label>
          <label className="f4-switch">
            <input
              type="checkbox"
              role="switch"
              checked={form.emailEnabled}
              disabled={!email.configured}
              aria-describedby="f4-email-hint"
              onChange={(event) => setForm({ ...form, emailEnabled: event.target.checked })}
            />
            <span className="f4-switch-track" aria-hidden="true" />
            {s.emailAlert}
          </label>
          <p id="f4-email-hint" className="f4-muted">
            {email.configured
              ? fill(s.emailAlertHint, { email: email.address })
              : s.errors.EMAIL_NOT_CONFIGURED}
          </p>
          <button type="submit" className="button" disabled={busy !== null}>
            {busy === "save" ? s.saving : s.save}
          </button>
        </form>
      </div>

      {day && (
        <p className="f4-filter">
          {fill(s.showing, { date: dayLabel(day) })}{" "}
          <button type="button" className="f4-link" onClick={() => setDay(null)}>
            {s.showAll}
          </button>
        </p>
      )}

      <section className="f4-card" aria-labelledby="f4-mine">
        <h3 id="f4-mine">{s.mine}</h3>
        {active.length ? (
          <ul className="f4-list">{active.map(reminderRow)}</ul>
        ) : (
          <p className="f4-muted">{day ? s.dayEmpty : s.mineEmpty}</p>
        )}
        {past.length > 0 && (
          <details className="f4-past">
            <summary>{s.past}</summary>
            <ul className="f4-list">{past.map(reminderRow)}</ul>
          </details>
        )}
      </section>

      <section className="f4-card" aria-labelledby="f4-upcoming">
        <h3 id="f4-upcoming">{s.upcoming}</h3>
        {schedule.length === 0 && <p className="f4-muted">{day ? s.dayEmpty : s.upcomingEmpty}</p>}
        <ul className="f4-list">
          {schedule.map((item) => {
            const href = detailsHref(item);
            return (
              <li key={`${item.type}-${item.id}`} className="f4-row">
                <span className="f4-row-icon">
                  <Icon name={ICONS[item.type]} />
                </span>
                <div className="f4-row-body">
                  <p className="f4-row-title">{item.title}</p>
                  <p className="f4-muted">
                    <time dateTime={item.at}>{when(item.at, item.allDay)}</time> ·{" "}
                    {s.types[item.type]}
                    {item.amount && item.currency
                      ? ` · ${new Intl.NumberFormat(locale, { style: "currency", currency: item.currency, maximumFractionDigits: 0 }).format(Number(item.amount))}`
                      : ` · ${s.statuses[item.status] ?? item.status}`}
                  </p>
                  <div className="f4-actions">
                    <button
                      type="button"
                      className="f4-link"
                      aria-label={fill(s.remindMeAbout, { title: item.title })}
                      onClick={() => prefill(item)}
                    >
                      {s.remindMe}
                    </button>
                    {href && (
                      <Link className="f4-link" href={href}>
                        {s.view}
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
