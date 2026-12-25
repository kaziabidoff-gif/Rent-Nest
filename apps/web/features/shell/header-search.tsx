"use client";

import { useSearchParams } from "next/navigation";
import { type Lang } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";

/** Today and the days after it, as Dhaka dates: "2026-12-25" and "Friday 25 Dec". */
function nextDays(count: number, lang: Lang) {
  const zone = { timeZone: "Asia/Dhaka" };
  const value = new Intl.DateTimeFormat("en-CA", zone);
  const label = new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", {
    ...zone,
    weekday: "long",
    day: "numeric",
    month: "short",
  });
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.now() + index * 24 * 60 * 60 * 1000);
    return { value: value.format(date), label: label.format(date).replace(",", "") };
  });
}

/** The search bar at the top of a computer screen. A plain form, so it works before scripts load. */
export function HeaderSearch() {
  const { t, lang } = useT();
  const params = useSearchParams();
  const days = nextDays(7, lang);
  return (
    <form
      className="header-search"
      role="search"
      action="/listings"
      // Starts again from the address when it changes, so the boxes show the current search.
      key={params.toString()}
    >
      <label className="header-search-where">
        <span>{t("shell.where")}</span>
        <input
          name="q"
          defaultValue={params.get("q") ?? ""}
          placeholder={t("shell.wherePlaceholder")}
          maxLength={100}
        />
      </label>
      <label>
        <span>{t("shell.what")}</span>
        <select name="show" defaultValue={params.get("show") ?? params.get("type") ?? ""}>
          <option value="">{t("shell.anything")}</option>
          <option value="EXPERIENCE">{t("explore.experiences")}</option>
          <option value="SHORT_TERM">{t("explore.stayVenues")}</option>
          <option value="LONG_TERM">{t("explore.homes")}</option>
        </select>
      </label>
      <label>
        <span>{t("shell.when")}</span>
        <select name="day" defaultValue={params.get("day") ?? ""}>
          <option value="">{t("shell.anyDay")}</option>
          {days.map((day) => (
            <option key={day.value} value={day.value}>
              {day.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" aria-label={t("hero.go")}>
        <SymbolIcon name="search" />
      </button>
    </form>
  );
}
