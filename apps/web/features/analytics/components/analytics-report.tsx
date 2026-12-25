"use client";

import { useState, type FormEvent } from "react";
import { type ListingType } from "@/features/listings/listings.types";
import {
  Feedback,
  LoadState,
  PageHead,
  Pager,
  Segmented,
  StatusBadge,
} from "@/features/admin/components/admin-ui";
import { useAdminAction, useAdminData } from "@/features/admin/components/use-admin-data";
import { analyticsApi, type AnalyticsOverview } from "../analytics.api";
import {
  PERIOD_OPTIONS,
  customRangeError,
  formatBdt,
  formatCount,
  formatPercent,
  formatRating,
  rangeLabel,
  type AnalyticsFilters,
  type AnalyticsPeriod,
} from "../format";
import { TrendChart } from "./trend-chart";
import "../analytics.css";

const PAGE_SIZE = 10;
const TYPE_OPTIONS: Array<["" | ListingType, string]> = [
  ["", "All listings"],
  ["LONG_TERM", "Long-term rentals"],
  ["EXPERIENCE", "Experiences"],
  ["SHORT_TERM", "Short-term & venues"],
];

const humanize = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (first) => first.toUpperCase());

/** Horizontal share bars for one status breakdown (e.g. listings by status). */
function StatusBars({ title, counts }: { title: string; counts: Record<string, number> }) {
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  return (
    <section className="admin-panel analytics-breakdown" aria-label={title}>
      <div className="admin-panel-head">
        <h2>{title}</h2>
        <span className="admin-meta">{formatCount(total)} total</span>
      </div>
      {total === 0 ? (
        <p className="admin-state">None in this period.</p>
      ) : (
        <ul className="analytics-bars">
          {Object.entries(counts).map(([status, count]) => (
            <li key={status}>
              <span className="analytics-bars-label">{humanize(status)}</span>
              <span className="analytics-bars-track" aria-hidden="true">
                <span style={{ width: `${(count / total) * 100}%` }} />
              </span>
              <span className="analytics-bars-value">{formatCount(count)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Kpi({
  label,
  value,
  sub,
  wide,
}: {
  label: string;
  value: string;
  sub?: string;
  wide?: boolean;
}) {
  return (
    <div className={`admin-stat analytics-kpi${wide ? " is-wide-value" : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {sub && <small>{sub}</small>}
    </div>
  );
}

function KpiCards({ data }: { data: AnalyticsOverview }) {
  const { listings, bookings, inquiries, visits, reviews, favourites } = data;
  return (
    <section className="admin-stats analytics-kpis" aria-label="Summary">
      <Kpi
        label="Listings"
        value={formatCount(listings.total)}
        sub={`${formatCount(listings.byStatus.PUBLISHED)} published · ${formatCount(listings.byStatus.PENDING_REVIEW)} in review · ${formatCount(listings.newInRange)} new`}
      />
      <Kpi
        label="Bookings"
        value={formatCount(bookings.total)}
        sub={`${formatCount(bookings.byStatus.CONFIRMED)} confirmed · ${formatCount(bookings.byStatus.COMPLETED)} completed`}
      />
      <Kpi
        label="Gross booking value (BDT)"
        value={formatBdt(bookings.grossBookingValue)}
        sub="Confirmed + completed bookings"
        wide
      />
      <Kpi
        label="Booking conversion"
        value={formatPercent(bookings.conversionRate)}
        sub={bookings.total ? "Confirmed or completed ÷ all bookings" : "No bookings yet"}
      />
      <Kpi
        label="Inquiries"
        value={formatCount(inquiries.total)}
        sub={`${formatCount(inquiries.byStatus.PENDING)} pending · ${formatCount(inquiries.byStatus.RESPONDED)} responded`}
      />
      <Kpi
        label="Visits"
        value={formatCount(visits.total)}
        sub={`${formatCount(visits.byStatus.COMPLETED)} completed · ${formatCount(visits.byStatus.REQUESTED)} requested`}
      />
      <Kpi
        label="Reviews"
        value={formatCount(reviews.total)}
        sub={
          reviews.averageRating === null
            ? "No ratings yet"
            : `Average ${formatRating(reviews.averageRating)}`
        }
      />
      <Kpi
        label="Favourites"
        value={formatCount(favourites.total)}
        sub="Listings saved by customers"
      />
    </section>
  );
}

/**
 * Admin provider analytics (spec 15): filters, KPI cards, status breakdowns, a trend chart, the provider
 * table and CSV export. Every number comes from /api/v1/admin/analytics; this screen only formats it.
 */
export function AnalyticsReport() {
  const [filters, setFilters] = useState<AnalyticsFilters>({ period: "30d" });
  const [provider, setProvider] = useState<{ id: string; name: string } | null>(null);
  const [page, setPage] = useState(1);
  const [customOpen, setCustomOpen] = useState(false);
  const [draft, setDraft] = useState({ from: "", to: "" });
  const [rangeError, setRangeError] = useState<string | null>(null);
  const exporter = useAdminAction();

  const applied: AnalyticsFilters = {
    ...filters,
    ...(provider ? { providerId: provider.id } : {}),
  };
  const key = JSON.stringify(applied);
  const overview = useAdminData(`analytics-overview:${key}`, (token) =>
    analyticsApi.overview(token, applied),
  );
  const providers = useAdminData(`analytics-providers:${key}:${page}`, (token) =>
    analyticsApi.providers(token, applied, page, PAGE_SIZE),
  );

  function update(next: AnalyticsFilters) {
    setFilters(next);
    setPage(1);
    exporter.setError(null);
    exporter.setNotice(null);
  }

  function choosePeriod(period: AnalyticsPeriod) {
    setRangeError(null);
    if (period === "custom") {
      // Start the custom range from the dates currently shown, and wait for Apply before reloading.
      setCustomOpen(true);
      if (!draft.from && overview.data)
        setDraft({ from: overview.data.range.from, to: overview.data.range.to });
      return;
    }
    setCustomOpen(false);
    update({ period, ...(filters.listingType ? { listingType: filters.listingType } : {}) });
  }

  function applyCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = customRangeError(draft.from, draft.to);
    setRangeError(error);
    if (!error) update({ ...filters, period: "custom", from: draft.from, to: draft.to });
  }

  function chooseType(value: "" | ListingType) {
    const next: AnalyticsFilters = { ...filters };
    if (value) next.listingType = value;
    else delete next.listingType;
    update(next);
  }

  function filterProvider(next: { id: string; name: string } | null) {
    setProvider(next);
    setPage(1);
  }

  async function exportCsv() {
    const file = await exporter.run(
      (token) => analyticsApi.providersCsv(token, applied),
      "CSV downloaded.",
    );
    if (!file) return;
    const url = URL.createObjectURL(file.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const data = overview.data;
  const activePeriod: AnalyticsPeriod = customOpen ? "custom" : filters.period;
  const noActivity =
    data &&
    data.listings.total === 0 &&
    data.bookings.total === 0 &&
    data.inquiries.total === 0 &&
    data.visits.total === 0 &&
    data.reviews.total === 0 &&
    data.favourites.total === 0;

  return (
    <>
      <PageHead eyebrow="Admin · Reports" title="Provider analytics">
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            overview.reload();
            providers.reload();
          }}
        >
          Refresh
        </button>
        <button
          type="button"
          className="button"
          onClick={() => void exportCsv()}
          disabled={exporter.pending}
          aria-busy={exporter.pending}
        >
          {exporter.pending ? "Exporting…" : "Export CSV"}
        </button>
      </PageHead>

      <div className="analytics-filters">
        <div className="admin-toolbar">
          <Segmented
            label="Date range"
            value={activePeriod}
            options={PERIOD_OPTIONS}
            onChange={choosePeriod}
          />
          <div className="admin-filters analytics-type">
            <label>
              Listing type
              <select
                value={filters.listingType ?? ""}
                onChange={(event) => chooseType(event.target.value as "" | ListingType)}
              >
                {TYPE_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {customOpen && (
          <form className="admin-filters" onSubmit={applyCustom} noValidate>
            <label>
              From
              <input
                type="date"
                value={draft.from}
                max={draft.to || undefined}
                onChange={(event) => setDraft({ ...draft, from: event.target.value })}
                required
              />
            </label>
            <label>
              To
              <input
                type="date"
                value={draft.to}
                min={draft.from || undefined}
                onChange={(event) => setDraft({ ...draft, to: event.target.value })}
                required
              />
            </label>
            <button type="submit" className="button secondary">
              Apply
            </button>
            {rangeError && (
              <p className="admin-meta analytics-range-error" role="alert">
                {rangeError}
              </p>
            )}
          </form>
        )}
        {provider && (
          <ul className="admin-chips" aria-label="Active filters">
            <li>
              Provider: {provider.name}
              <button
                type="button"
                aria-label={`Remove provider filter ${provider.name}`}
                onClick={() => filterProvider(null)}
              >
                ×
              </button>
            </li>
          </ul>
        )}
        {data && (
          <p className="admin-meta">
            {rangeLabel(data.range.from, data.range.to)} · Bangladesh time · shown per{" "}
            {data.range.granularity}
          </p>
        )}
      </div>

      <Feedback error={exporter.error} notice={exporter.notice} />

      <LoadState loading={overview.loading} error={overview.error} onRetry={overview.reload}>
        {data && (
          <>
            {noActivity && (
              <p className="admin-notice" role="status">
                No listings or activity match these filters yet. Try a longer date range or another
                listing type.
              </p>
            )}
            <KpiCards data={data} />
            <section className="admin-panel">
              <div className="admin-panel-head">
                <h2>Trends</h2>
              </div>
              <TrendChart points={data.trends} granularity={data.range.granularity} />
            </section>
            <div className="admin-columns">
              <StatusBars title="Listings by status" counts={data.listings.byStatus} />
              <StatusBars title="Bookings by status" counts={data.bookings.byStatus} />
            </div>
          </>
        )}
      </LoadState>

      <section className="admin-panel">
        <div className="admin-panel-head">
          <h2>Top providers</h2>
          <span className="admin-meta">Ranked by gross booking value</span>
        </div>
        <LoadState
          loading={providers.loading}
          error={providers.error}
          onRetry={providers.reload}
          empty={providers.data?.data.length === 0}
          emptyText="No providers have listings matching these filters."
        >
          <div className="admin-table-wrap">
            <table className="admin-table analytics-table">
              <thead>
                <tr>
                  <th scope="col">Provider</th>
                  <th scope="col">Listings</th>
                  <th scope="col">Bookings</th>
                  <th scope="col">Gross value</th>
                  <th scope="col">Conversion</th>
                  <th scope="col">Inquiries</th>
                  <th scope="col">Visits</th>
                  <th scope="col">Rating</th>
                  <th scope="col">Favourites</th>
                </tr>
              </thead>
              <tbody>
                {providers.data?.data.map((row) => (
                  <tr key={row.providerId}>
                    <td>
                      <button
                        type="button"
                        className="admin-link-button analytics-provider"
                        onClick={() =>
                          filterProvider({ id: row.providerId, name: row.providerName })
                        }
                        title="Show the report for this provider only"
                      >
                        {row.providerName}
                      </button>
                      <p className="admin-meta">{row.email}</p>
                      <StatusBadge value={row.verificationStatus} />
                    </td>
                    <td>
                      {formatCount(row.listings.total)}
                      <p className="admin-meta">{formatCount(row.listings.published)} published</p>
                    </td>
                    <td>
                      {formatCount(row.bookings.total)}
                      <p className="admin-meta">{formatCount(row.bookings.completed)} completed</p>
                    </td>
                    <td className="analytics-num">{formatBdt(row.grossBookingValue)}</td>
                    <td>{formatPercent(row.conversionRate)}</td>
                    <td>{formatCount(row.inquiries)}</td>
                    <td>
                      {formatCount(row.visits.total)}
                      <p className="admin-meta">{formatCount(row.visits.completed)} completed</p>
                    </td>
                    <td>
                      {formatRating(row.reviews.averageRating)}
                      <p className="admin-meta">
                        {formatCount(row.reviews.total)}{" "}
                        {row.reviews.total === 1 ? "review" : "reviews"}
                      </p>
                    </td>
                    <td>{formatCount(row.favourites)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager pagination={providers.data?.pagination} onPage={setPage} />
        </LoadState>
      </section>
    </>
  );
}
