"use client";

import Link from "next/link";
import { adminApi, formatDate, fullName } from "../../lib/admin-api";
import { LoadState, PageHead, StatusBadge } from "./components/admin-ui";
import { useAdminData } from "./components/use-admin-data";

export default function AdminOverviewPage() {
  const { data, error, loading, reload } = useAdminData("overview", (token) => adminApi.overview(token));

  return (
    <>
      <PageHead eyebrow="Admin dashboard" title="Overview">
        <button type="button" className="button secondary" onClick={reload}>Refresh</button>
      </PageHead>
      <LoadState loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <section className="admin-stats" aria-label="Needs attention">
              <Link className="admin-stat is-urgent" href="/admin/listings"><span>Listings to review</span><strong>{data.listings.PENDING_REVIEW}</strong></Link>
              <Link className="admin-stat is-urgent" href="/admin/providers"><span>Providers to verify</span><strong>{data.providersPending}</strong></Link>
              <Link className="admin-stat" href="/admin/listings?status=PUBLISHED"><span>Live listings</span><strong>{data.listings.PUBLISHED}</strong></Link>
              <Link className="admin-stat" href="/admin/users"><span>Users</span><strong>{data.users}</strong></Link>
            </section>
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
                  <li><span>Verified providers</span><strong>{data.providersVerified}</strong></li>
                  <li><span>Admins</span><strong>{data.admins}</strong></li>
                  <li><span>Deactivated accounts</span><strong>{data.inactiveUsers}</strong></li>
                </ul>
              </section>
            </div>
            <section className="admin-panel">
              <div className="admin-panel-head"><h2>Recent decisions</h2><Link href="/admin/activity">See all</Link></div>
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
