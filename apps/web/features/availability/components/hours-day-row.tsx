import { useT } from "@/shared/i18n/provider";
import { DEFAULT_WINDOW, MAX_WINDOWS, dayIssues, openDay, type EditableDay } from "../hours-model";

/** One weekday: an open/closed switch and its time ranges. */
export function HoursDayRow({
  id,
  name,
  day,
  onChange,
}: {
  id: string;
  name: string;
  day: EditableDay;
  onChange: (day: EditableDay) => void;
}) {
  const { t } = useT();
  const issues = dayIssues(day);

  function setTime(index: number, field: "start" | "end", value: string) {
    const windows = day.windows.map((entry, i) =>
      i === index ? { ...entry, [field]: value } : entry,
    );
    onChange({ ...day, windows });
  }

  return (
    <div className="hours-row">
      <label className="hours-day" htmlFor={`${id}-open`}>
        <input
          id={`${id}-open`}
          type="checkbox"
          role="switch"
          className="hours-switch"
          checked={day.open}
          onChange={(event) =>
            onChange(event.target.checked ? openDay(day) : { ...day, open: false })
          }
        />
        <span>{name}</span>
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
                    onChange={(event) => setTime(index, "start", event.target.value)}
                    aria-invalid={!!issues[index]}
                  />
                </label>
                <label>
                  {t("hours.closes")}
                  <input
                    type="time"
                    value={window.end}
                    step={900}
                    onChange={(event) => setTime(index, "end", event.target.value)}
                    aria-invalid={!!issues[index]}
                  />
                </label>
                <button
                  type="button"
                  className="button secondary"
                  aria-label={`${t("hours.remove")} · ${name}`}
                  onClick={() => {
                    const windows = day.windows.filter((_, i) => i !== index);
                    onChange(windows.length ? { ...day, windows } : { open: false, windows: [] });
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
            onClick={() => onChange({ ...day, windows: [...day.windows, { ...DEFAULT_WINDOW }] })}
          >
            + {t("hours.add")}
          </button>
        )}
      </div>
    </div>
  );
}
