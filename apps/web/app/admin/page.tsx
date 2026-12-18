"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adminApi, formatDate, fullName } from "../../features/admin/api";
import { API_BASE_URL } from "../../shared/api/client";
import { useT } from "../../shared/i18n/provider";
import { LoadState, PageHead, StatusBadge } from "../../features/admin/components/admin-ui";
import { useAdminData } from "../../features/admin/components/use-admin-data";

/** One overview card. It loads on its own, so one failing card never blanks the page. */
function Card({ label, value, href, urgent, soon, loading, error, onRetry }: { label: string; value?: React.ReactNode; href?: string; urgent?: boolean; soon?: string; loading?: boolean; error?: boolean; onRetry?: () => void }) {
  const body = (
    <>
      <span>{label}</span>
      {soon ? <strong className="admin-soon-text">{soon}</strong> : loading ? <strong>…</strong> : error ? <button type="button" className="admin-link-button" onClick={onRetry}>Try again</button> : <strong>{value}</strong>}
    </>
  );
  if (soon || !href || loading || error) return <div className={`admin-stat${soon ? " is-soon" : ""}`} aria-disabled={soon ? true : undefined}>{body}</div>;
  return <Link className={`admin-stat${urgent ? " is-urgent" : ""}`} href={href}>{body}</Link>;
}

function useHealth() {
  const [state, setState] = useState<"checking" | "ready" | "down">("checking");
  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE_URL}/health/ready`).then((response) => { if (alive) setState(response.ok ? "ready" : "down"); }).catch(() => { if (alive) setState("down"); });
    return () => { alive = false; };
  }, []);
  return state;
}

export default function AdminOverviewPage() {
  const { t } = useT();
  const overview = useAdminData("overview", (token) => adminApi.overview(token));
  const hosts = useAdminData("overview-hosts", (token) => adminApi.providers(token, { status: "PENDING" }));
  const approvals = useAdminData("overview-approvals", (token) => adminApi.listings(token, { status: "PENDING_REVIEW" }));
  const health = useHealth();
  const data = overview.data;
  const soon = t("card.soon");

  return (
    <>
      <PageHead eyebrow="Admin dashboard" title="Overview">
        <button type="button" className="button secondary" onClick={() => { overview.reload(); hosts.reload(); approvals.reload(); }}>Refresh</button>
      </PageHead>

      <section className="admin-stats" aria-label="Needs attention">
        <Card label="Pending host applications" href="/admin/hosts" urgent value={data?.providersPending} loading={overview.loading} error={Boolean(overview.error)} onRetry={overview.reload} />
        <Card label="Listings awaiting review" href="/admin/listings?status=PENDING_REVIEW" urgent value={data?.listings.PENDING_REVIEW} loading={overview.loading} error={Boolean(overview.error)} onRetry={overview.reload} />
        <Card label="New users (7 days)" href="/admin/users" value={data?.newUsers7d} loading={overview.loading} error={Boolean(overview.error)} onRetry={overview.reload} />
        <Card label="Open reports" soon={soon} />
        <Card label="Bookings & revenue" soon={soon} />
        <div className="admin-stat"><span>System health</span><strong className={`admin-health${health === "down" ? " is-down" : ""}`}>{health === "checking" ? "…" : health === "ready" ? "Ready" : "Not ready"}</strong></div>
      </section>

      <div className="admin-columns">
        <section className="admin-panel">
          <div className="admin-panel-head"><h2>Host applications</h2><Link href="/admin/hosts">See all</Link></div>
          <LoadState loading={hosts.loading} error={hosts.error} onRetry={hosts.reload} empty={hosts.data?.data.length === 0} emptyText={t("state.adminClear")}>
            <ul className="admin-timeline">
              {hosts.data?.data.slice(0, 5).map((host) => (
                <li key={host.id}><span><Link href={`/admin/hosts/${host.id}`}>{fullName(host.user)}</Link> · {[host.area, host.city].filter(Boolean).join(", ")}</span><time>{formatDate(host.submittedAt)}</time></li>
              ))}
            </ul>
          </LoadState>
        </section>
        <section className="admin-panel">
          <div className="admin-panel-head"><h2>Listings awaiting review</h2><Link href="/admin/listings?status=PENDING_REVIEW">See all</Link></div>
          <LoadState loading={approvals.loading} error={approvals.error} onRetry={approvals.reload} empty={approvals.data?.data.length === 0} emptyText={t("state.adminClear")}>
            <ul className="admin-timeline">
              {approvals.data?.data.slice(0, 5).map((listing) => (
                <li key={listing.id}><span><Link href={`/admin/listings/${listing.id}`}>{listing.title}</Link> · {listing.city}</span><time>{formatDate(listing.updatedAt)}</time></li>
              ))}
            </ul>
          </LoadState>
        </section>
      </div>

      <LoadState loading={overview.loading} error={overview.error} onRetry={overview.reload}>
        {data && (
          <>
            <div className="admin-columns">
              <section className="admin-panel">
                <h2>Listings by status</h2>
                <ul className="admin-kv">
                  {Object.entries(data.listings).map(([status, count]) => (
                    <li key={status}><Link href={`/admin/listings?status=${status}`}><StatusBadge value={status} /></Link><strong>{count}</strong></li>
                  ))}
                </ul>
              </section>
              <section className="admin-panel">
                <h2>People</h2>
                <ul className="admin-kv">
                  <li><span>Users</span><strong>{data.users}</strong></li>
                  <li><span>Approved hosts</span><strong>{data.providersVerified}</strong></li>
                  <li><span>Admins</span><strong>{data.admins}</strong></li>
                  <li><span>Deactivated accounts</span><strong>{data.inactiveUsers}</strong></li>
                </ul>
              </section>
            </div>
            <section className="admin-panel">
              <div className="admin-panel-head"><h2>Recent decisions</h2><Link href="/admin/activity">Audit log</Link></div>
              {data.recentDecisions.length === 0 ? <p className="admin-state">No decisions yet.</p> : (
                <ul className="admin-timeline">
                  {data.recentDecisions.map((record) => (
                    <li key={record.id}>
                      <StatusBadge value={record.decision} />
                      <span><Link href={`/admin/listings/${record.listing?.id}`}>{record.listing?.title}</Link> by {fullName(record.admin)}{record.reason ? ` — ${record.reason}` : ""}</span>
                      <time>{formatDate(record.createdAt)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </LoadState>
    </>
  );
}
