"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { localeFor } from "../../../shared/i18n";
import { useT } from "../../../shared/i18n/provider";
import { Skeleton } from "../../../shared/ui/states";
import { availabilityApi } from "../api";
import { WEEK_ORDER } from "../calendar-math";
import {
  DEFAULT_WINDOW,
  MAX_WINDOWS,
  dayIssues,
  fromDto,
  hasIssues,
  openDay,
  presets,
  sameModel,
  toDto,
  type EditableDay,
  type HoursModel,
} from "../hours-model";

type Loaded = { key: string; model: HoursModel | null; failed: boolean };

/** Seven rows (Saturday first), each an open/closed switch with up to four time ranges, plus one-click presets. */
export function WeeklyHoursEditor({
  listingId,
  onSaved,
}: {
  listingId: string;
  onSaved: () => void;
}) {
  const { t, lang } = useT();
  const { getToken } = useAuth();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [model, setModel] = useState<HoursModel | null>(null);
  const [baseline, setBaseline] = useState<HoursModel | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const key = `${listingId}|${reloadKey}`;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error();
        const data = await availabilityApi.provider(token, listingId);
        if (cancelled) return;
        const initial = fromDto(data.weekly);
        setModel(initial);
        setBaseline(initial);
        setMessage(null);
        setLoaded({ key, model: initial, failed: false });
      } catch {
        if (!cancelled) setLoaded({ key, model: null, failed: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken, listingId, key]);

  const dirty = !!model && !!baseline && !sameModel(model, baseline);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const current = loaded && loaded.key === key ? loaded : null;
  if (!current)
    return (
      <div role="status" aria-label={t("avail.loading")}>
        <Skeleton height={320} />
      </div>
    );
  if (current.failed || !model)
    return (
      <div role="alert" className="avail-note">
        <p>{t("hours.loadError")}</p>
        <button
          type="button"
          className="button secondary"
          onClick={() => setReloadKey((value) => value + 1)}
        >
          {t("state.retry")}
        </button>
      </div>
    );

  const dayName = (weekday: number) =>
    new Intl.DateTimeFormat(localeFor(lang), { weekday: "long", timeZone: "UTC" }).format(
      new Date(Date.UTC(2023, 0, 1 + weekday)),
    );
  const update = (day: number, next: EditableDay) => {
    setMessage(null);
    setModel(model.map((entry, index) => (index === day ? next : entry)));
  };
  const invalid = hasIssues(model);

  async function save() {
    if (!model || invalid) return;
    setSaving(true);
    setMessage(null);
    try {
      const token = await getToken();
      if (!token) throw new Error();
      const result = await availabilityApi.saveWeekly(token, listingId, toDto(model));
      const saved = fromDto(result.weekly);
      setModel(saved);
      setBaseline(saved);
      const outside = result.warnings?.bookingsOutsideHours ?? 0;
      setMessage({
        kind: "ok",
        text: outside ? `${t("hours.saved")} ${t("hours.warn", { n: outside })}` : t("hours.saved"),
      });
      onSaved();
    } catch (cause) {
      setMessage({
        kind: "error",
        text: cause instanceof Error && cause.message ? cause.message : t("hours.saveError"),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="hours">
      <h3>{t("hours.title")}</h3>
      <p className="avail-note">{t("hours.help")}</p>
      <div className="hours-presets" role="group" aria-label={t("hours.title")}>
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            setMessage(null);
            setModel(presets.daily());
          }}
        >
          {t("hours.preset.daily")}
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            setMessage(null);
            setModel(presets.weekdays());
          }}
        >
          {t("hours.preset.weekdays")}
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            setMessage(null);
            setModel(presets.copyFirst(model, WEEK_ORDER));
          }}
        >
          {t("hours.preset.copy")}
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            setMessage(null);
            setModel(presets.clear());
          }}
        >
          {t("hours.preset.clear")}
        </button>
      </div>

      {WEEK_ORDER.map((weekday) => {
        const day = model[weekday];
        const issues = dayIssues(day);
        const id = `hours-${weekday}`;
        return (
          <div key={weekday} className="hours-row">
            <label className="hours-day" htmlFor={`${id}-open`}>
              <input
                id={`${id}-open`}
                type="checkbox"
                role="switch"
                className="hours-switch"
                checked={day.open}
                onChange={(event) =>
                  update(weekday, event.target.checked ? openDay(day) : { ...day, open: false })
                }
              />
              <span>{dayName(weekday)}</span>
            </label>
            <div className="hours-windows">
              {!day.open && <p className="hours-closed">{t("hours.closed")}</p>}
              {day.open &&
                day.windows.map((window, index) => (
                  <div key={index}>
                    <div className="hours-window">
                      <label>
                        {t("hours.opens")}
                        <input
                          type="time"
                          value={window.start}
                          step={900}
                          onChange={(event) =>
                            update(weekday, {
                              ...day,
                              windows: day.windows.map((entry, i) =>
                                i === index ? { ...entry, start: event.target.value } : entry,
                              ),
                            })
                          }
                          aria-invalid={!!issues[index]}
                        />
                      </label>
                      <label>
                        {t("hours.closes")}
                        <input
                          type="time"
                          value={window.end}
                          step={900}
                          onChange={(event) =>
                            update(weekday, {
                              ...day,
                              windows: day.windows.map((entry, i) =>
                                i === index ? { ...entry, end: event.target.value } : entry,
                              ),
                            })
                          }
                          aria-invalid={!!issues[index]}
                        />
                      </label>
                      <button
                        type="button"
                        className="button secondary"
                        aria-label={`${t("hours.remove")} · ${dayName(weekday)}`}
                        onClick={() => {
                          const windows = day.windows.filter((_, i) => i !== index);
                          update(
                            weekday,
                            windows.length ? { ...day, windows } : { open: false, windows: [] },
                          );
                        }}
                      >
                        ✕
                      </button>
                    </div>
                    {issues[index] === "overlap" && (
                      <p className="hours-error" role="alert">
                        {t("hours.errOverlap")}
                      </p>
                    )}
                    {(issues[index] === "end" || issues[index] === "format") && (
                      <p className="hours-error" role="alert">
                        {t("hours.errEnd")}
                      </p>
                    )}
                  </div>
                ))}
              {day.open && day.windows.length < MAX_WINDOWS && (
                <button
                  type="button"
                  className="link-button"
                  onClick={() =>
                    update(weekday, { ...day, windows: [...day.windows, { ...DEFAULT_WINDOW }] })
                  }
                >
                  + {t("hours.add")}
                </button>
              )}
            </div>
          </div>
        );
      })}

      <div className="hours-footer">
        <button
          type="button"
          className="button"
          disabled={saving || invalid || !dirty}
          onClick={save}
        >
          {saving ? t("hours.saving") : t("hours.save")}
        </button>
        {dirty && <span className="avail-note">{t("hours.unsaved")}</span>}
        {message && (
          <span
            role={message.kind === "error" ? "alert" : "status"}
            className={message.kind === "error" ? "avail-error" : "avail-note"}
          >
            {message.text}
          </span>
        )}
      </div>
    </div>
  );
}
