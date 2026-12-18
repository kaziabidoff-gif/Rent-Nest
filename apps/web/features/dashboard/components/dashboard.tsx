"use client";

import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getListings, type Listing, type ShortTermCategory } from "../../listings/api";
import { CATEGORIES } from "../../listings/categories";
import { CATEGORY_LABELS } from "../../listings/listing-format";
import { useT } from "../../../shared/i18n/provider";
import { EmptyState, ErrorState, Skeleton } from "../../../shared/ui/states";
import { ListingCard } from "../../listings/components/listing-card";
import "../dashboard.css";

const SHORT_TERM_CATEGORIES = Object.entries(CATEGORY_LABELS) as Array<[ShortTermCategory, string]>;

/** The customer "Explore" section: shared search, category tiles and a "More to explore" row (spec 11 §7.1). */
export function Dashboard() {
  const { t } = useT();
  const { isLoaded, isSignedIn } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(() => {
    setState("loading");
    getListings("?limit=6").then((items) => { setListings(items); setState("ready"); }).catch(() => setState("error"));
  }, []);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    // Starting a fetch from an effect is the intended pattern; state is set from its callbacks.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [isLoaded, isSignedIn, load]);

  const row = useMemo(() => listings.slice(0, 6), [listings]);

  return (
    <main className="dashboard-explore">
      <form className="dashboard-search" action="/listings" method="get" role="search" aria-label={t("dash.search.submit")}>
        <label><span>{t("dash.search.location")}</span><input name="q" placeholder={t("dash.search.placeholder")} maxLength={100} /></label>
        <label><span>{t("dash.search.type")}</span><select name="type" defaultValue=""><option value="">{t("dash.search.all")}</option><option value="LONG_TERM">{t("dash.search.long")}</option><option value="SHORT_TERM">{t("dash.search.short")}</option></select></label>
        <label><span>Category</span><select name="category" defaultValue=""><option value="">Any category</option>{SHORT_TERM_CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <button className="button" type="submit">{t("dash.search.submit")}</button>
      </form>

      <section className="dashboard-section" aria-labelledby="explore-title">
        <h2 id="explore-title">{t("dash.explore.title")}</h2>
        <div className="category-grid">{CATEGORIES.map((category) => category.query !== null
          ? <Link className="category-card" href={`/listings${category.query}`} key={category.label}><span className="category-icon" aria-hidden="true">{category.icon}</span><span>{category.label}</span></Link>
          : <div className="category-card disabled" aria-disabled="true" key={category.label}><span className="category-icon" aria-hidden="true">{category.icon}</span><span>{category.label}</span><span className="category-soon">{t("card.soon")}</span></div>)}</div>
      </section>

      <section className="dashboard-section" aria-labelledby="more-title">
        <div className="section-head"><h2 id="more-title">{t("dash.explore.more")}</h2><Link href="/listings">{t("dash.viewAll")} →</Link></div>
        {state === "loading" && <div className="listing-grid" aria-busy="true">{[0, 1, 2].map((n) => <Skeleton key={n} height={220} />)}</div>}
        {state === "error" && <ErrorState onRetry={load} />}
        {state === "ready" && row.length === 0 && <EmptyState title="New listings are arriving soon." body="Check back soon as providers publish their spaces." />}
        {state === "ready" && row.length > 0 && <div className="listing-grid">{row.map((listing) => <ListingCard key={listing.id} listing={listing} />)}</div>}
      </section>
    </main>
  );
}
