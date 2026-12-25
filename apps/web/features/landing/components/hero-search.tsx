"use client";

import Link from "next/link";
import { useT } from "../../../shared/i18n/provider";
import { Icon } from "../../../shared/ui/icons/icon";
import { CATEGORIES } from "../../listings/categories";

/** Search first (research: keep search visible in the hero): a glass form plus quick category chips. Opens /listings. */
export function HeroSearch() {
  const { t } = useT();
  return (
    <div className="hero-search-wrap">
      <form
        className="hero-search glass glass--strong"
        action="/listings"
        method="get"
        role="search"
        aria-label={t("hero.go")}
      >
        <label className="hero-field">
          <Icon name="pin" size={18} />
          <span className="sr-only">{t("hero.where")}</span>
          <input name="q" placeholder={t("hero.where")} maxLength={100} autoComplete="off" />
        </label>
        <label className="hero-field narrow">
          <Icon name="layers" size={18} />
          <span className="sr-only">{t("dash.search.type")}</span>
          <select name="type" defaultValue="">
            <option value="">{t("dash.search.all")}</option>
            <option value="LONG_TERM">{t("dash.search.long")}</option>
            <option value="SHORT_TERM">{t("dash.search.short")}</option>
          </select>
        </label>
        <button className="button" type="submit">
          <Icon name="search" size={18} />
          {t("hero.go")}
        </button>
      </form>
      <ul className="hero-chips" aria-label={t("hero.quick")}>
        {CATEGORIES.filter((category) => category.query !== null).map((category) => (
          <li key={category.label}>
            <Link href={`/listings${category.query}`} className="hero-chip">
              <Icon name={category.icon} size={16} />
              {category.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
