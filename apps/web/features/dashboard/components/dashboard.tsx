"use client";

import { useT } from "../../../shared/i18n/provider";
import { Card, IconBadge } from "../../../shared/ui/surfaces";
import { CategoryTiles } from "./category-tiles";
import { DashboardSearch } from "./dashboard-search";
import { ExploreRow } from "./explore-row";
import "../dashboard.css";

/** The customer "Explore" section: search tile, category tiles and a "More to explore" card (spec 11 §7.1). Each part lives in its own file. */
export function Dashboard() {
  const { t } = useT();
  return (
    <main className="dashboard-explore">
      <Card as="section" tone="sage" className="search-card hydro">
        <div className="search-card-head">
          <IconBadge name="search" tone="forest" />
          <h2>{t("dash.search.title")}</h2>
        </div>
        <DashboardSearch />
      </Card>
      <CategoryTiles />
      <ExploreRow />
    </main>
  );
}
