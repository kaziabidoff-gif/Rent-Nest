"use client";

import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import { CATEGORY_LABELS } from "@/features/listings/listing-format";
import { type ShortTermCategory } from "@/features/listings/listings.types";

const SHORT_TERM_CATEGORIES = Object.entries(CATEGORY_LABELS) as Array<[ShortTermCategory, string]>;

/** The dashboard search tile: a glass form that opens /listings with the chosen filters. */
export function DashboardSearch() {
  const { t } = useT();
  return (
    <form
      className="dashboard-search"
      action="/listings"
      method="get"
      role="search"
      aria-label={t("dash.search.submit")}
    >
      <label>
        <span>{t("dash.search.location")}</span>
        <input name="q" placeholder={t("dash.search.placeholder")} maxLength={100} />
      </label>
      <label>
        <span>{t("dash.search.type")}</span>
        <select name="type" defaultValue="">
          <option value="">{t("dash.search.all")}</option>
          <option value="LONG_TERM">{t("dash.search.long")}</option>
          <option value="SHORT_TERM">{t("dash.search.short")}</option>
        </select>
      </label>
      <label>
        <span>Category</span>
        <select name="category" defaultValue="">
          <option value="">Any category</option>
          {SHORT_TERM_CATEGORIES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button className="button" type="submit">
        <Icon name="search" size={18} />
        {t("dash.search.submit")}
      </button>
    </form>
  );
}
