"use client";

import { localeFor } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { Skeleton } from "@/shared/ui/states/states";
import { WEEK_ORDER } from "../calendar-math";
import { presets, type HoursModel } from "../hours-model";
import { useWeeklyHours } from "../use-weekly-hours";
import { HoursDayRow } from "./hours-day-row";

/** Seven rows (Saturday first), each an open/closed switch with up to four time ranges, plus one-click presets. */
export function WeeklyHoursEditor({
  listingId,
  onSaved,
}: {
  listingId: string;
  onSaved: () => void;
}) {
  const { t, lang } = useT();
  const hours = useWeeklyHours(listingId, onSaved);
  const { current, model, dirty, invalid, saving, message, save } = hours;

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
        <button type="button" className="button secondary" onClick={hours.reload}>
          {t("state.retry")}
        </button>
      </div>
    );

  const dayName = (weekday: number) =>
    new Intl.DateTimeFormat(localeFor(lang), { weekday: "long", timeZone: "UTC" }).format(
      new Date(Date.UTC(2023, 0, 1 + weekday)),
    );
  const presetButtons: Array<[label: "daily" | "weekdays" | "copy" | "clear", () => HoursModel]> = [
    ["daily", presets.daily],
    ["weekdays", presets.weekdays],
    ["copy", () => presets.copyFirst(model, WEEK_ORDER)],
    ["clear", presets.clear],
  ];

  return (
    <div className="hours">
      <h3>{t("hours.title")}</h3>
      <p className="avail-note">{t("hours.help")}</p>
      <div className="hours-presets" role="group" aria-label={t("hours.title")}>
        {presetButtons.map(([label, build]) => (
          <button
            key={label}
            type="button"
            className="button secondary"
            onClick={() => hours.edit(build())}
          >
            {t(`hours.preset.${label}`)}
          </button>
        ))}
      </div>

      {WEEK_ORDER.map((weekday) => (
        <HoursDayRow
          key={weekday}
          id={`hours-${weekday}`}
          name={dayName(weekday)}
          day={model[weekday]}
          onChange={(next) =>
            hours.edit(model.map((entry, index) => (index === weekday ? next : entry)))
          }
        />
      ))}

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
