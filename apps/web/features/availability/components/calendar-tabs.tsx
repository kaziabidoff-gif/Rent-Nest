import { useT } from "@/shared/i18n/provider";

export type CalendarTab = "calendar" | "hours";

export function CalendarTabs({
  tab,
  onChange,
}: {
  tab: CalendarTab;
  onChange: (tab: CalendarTab) => void;
}) {
  const { t } = useT();

  function switchWithArrows(key: string, from: CalendarTab) {
    if (key !== "ArrowRight" && key !== "ArrowLeft") return;
    const other = from === "calendar" ? "hours" : "calendar";
    onChange(other);
    document.getElementById(`hcal-tab-${other}`)?.focus();
  }

  return (
    <div className="hcal-tabs" role="tablist" aria-label={t("host.cal.title")}>
      {(["calendar", "hours"] as const).map((name) => (
        <button
          key={name}
          type="button"
          role="tab"
          id={`hcal-tab-${name}`}
          aria-selected={tab === name}
          aria-controls={`hcal-panel-${name}`}
          tabIndex={tab === name ? 0 : -1}
          className="hcal-tab"
          onClick={() => onChange(name)}
          onKeyDown={(event) => switchWithArrows(event.key, name)}
        >
          {t(`host.cal.tab.${name}` as never)}
        </button>
      ))}
    </div>
  );
}
