"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";
import { apiRequest, jsonBody } from "@/shared/api/client";
import { useT } from "@/shared/i18n/provider";
import { useAsk, useConfirm } from "@/shared/ui/confirm/confirm-box";
import { EmptyState, ErrorState, Skeleton } from "@/shared/ui/states/states";
import { sortBookings, sortVisits } from "../customer-bookings.helpers";
import type { CustomerBooking, CustomerVisit } from "../customer-bookings.types";
import { BookingFeatureCard } from "./booking-feature-card";
import { VisitRowCard } from "./visit-row-card";
import "../customer-bookings.css";

/** Customer Bookings page combining short-term bookings and long-term property viewings. */
export function CustomerBookingsPage() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { t } = useT();
  const ask = useAsk();
  const confirm = useConfirm();

  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(true);
  const [bookingsError, setBookingsError] = useState("");

  const [visits, setVisits] = useState<CustomerVisit[]>([]);
  const [visitsLoading, setVisitsLoading] = useState(true);
  const [visitsError, setVisitsError] = useState("");

  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadBookings = useCallback(async () => {
    setBookingsLoading(true);
    setBookingsError("");
    try {
      const token = await getToken();
      if (!token) throw new Error(t("bookings.loadFailed"));
      await ensureApiUser(token);
      const data = await apiRequest<CustomerBooking[]>("/api/v1/bookings", token);
      setBookings(sortBookings(data));
      setNowMs(Date.now());
    } catch (cause) {
      setBookingsError(cause instanceof Error ? cause.message : t("bookings.loadFailed"));
    } finally {
      setBookingsLoading(false);
    }
  }, [getToken, t]);

  const loadVisits = useCallback(async () => {
    setVisitsLoading(true);
    setVisitsError("");
    try {
      const token = await getToken();
      if (!token) throw new Error(t("bookings.visits.loadFailed"));
      await ensureApiUser(token);
      const data = await apiRequest<CustomerVisit[]>("/api/v1/visits", token);
      setVisits(sortVisits(data));
      setNowMs(Date.now());
    } catch (cause) {
      setVisitsError(cause instanceof Error ? cause.message : t("bookings.visits.loadFailed"));
    } finally {
      setVisitsLoading(false);
    }
  }, [getToken, t]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    void loadBookings();
    void loadVisits();
  }, [isLoaded, isSignedIn, loadBookings, loadVisits]);

  async function cancelBooking(booking: CustomerBooking) {
    const reason = await ask({
      title: t("bookings.cancel.title"),
      message: booking.payment ? t("bookings.cancel.paidTerms") : t("bookings.cancel.unpaidTerms"),
      label: t("bookings.cancel.reason"),
      confirmLabel: t("bookings.cancel.confirm"),
      cancelLabel: t("bookings.cancel.keep"),
      danger: true,
    });
    if (reason === null) return;
    setBusyId(booking.id);
    setActionError("");
    setNotice("");
    try {
      const token = await getToken();
      await apiRequest(`/api/v1/bookings/${booking.id}/cancellations`, token, {
        method: "POST",
        body: jsonBody({ reason }),
      });
      await loadBookings();
      setNotice(t("bookings.cancel.done"));
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : t("bookings.actionFailed"));
    } finally {
      setBusyId("");
    }
  }

  async function runVisitAction(
    visit: CustomerVisit,
    endpoint: string,
    payload?: Record<string, string>,
  ) {
    setBusyId(visit.id);
    setActionError("");
    setNotice("");
    try {
      const token = await getToken();
      await apiRequest(`/api/v1/visits${endpoint}`, token, {
        method: "POST",
        body: payload ? jsonBody(payload) : jsonBody({}),
      });
      await loadVisits();
      setNotice(t("visits.updated"));
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : t("bookings.actionFailed"));
    } finally {
      setBusyId("");
    }
  }

  async function requestVisitCancel(visit: CustomerVisit) {
    const ok = await confirm({
      title: t("visits.cancel.title"),
      confirmLabel: t("visits.cancel.confirm"),
      cancelLabel: t("dialog.back"),
      danger: true,
    });
    if (!ok) return;
    await runVisitAction(visit, `/${visit.id}/request-cancellation`);
  }

  if (!isLoaded || !isSignedIn) {
    return (
      <section className="cb-page" aria-label={t("bookings.title")}>
        <Skeleton height={38} width={160} />
        <Skeleton height={240} />
      </section>
    );
  }

  return (
    <section className="cb-page">
      <header className="cb-header">
        <h1>{t("bookings.title")}</h1>
        <p className="cb-subtitle">{t("bookings.subtitle")}</p>
        <p className="cb-tz-note">{t("bookings.tzNote")}</p>
      </header>

      {actionError && (
        <div className="cb-feedback is-error" role="alert">
          {actionError}
        </div>
      )}
      {notice && (
        <div className="cb-feedback is-ok" role="status">
          {notice}
        </div>
      )}

      <section className="cb-section" aria-labelledby="cb-bookings-heading">
        <div className="cb-section-head">
          <h2 id="cb-bookings-heading">{t("bookings.section.bookings")}</h2>
        </div>

        {bookingsLoading ? (
          <div className="cb-loading-grid" role="status" aria-label={t("bookings.loading")}>
            <Skeleton height={260} />
            <Skeleton height={160} />
          </div>
        ) : bookingsError ? (
          <ErrorState message={bookingsError} onRetry={() => void loadBookings()} />
        ) : bookings.length === 0 ? (
          <EmptyState
            title={t("bookings.empty.title")}
            body={t("bookings.empty.body")}
            action={{ label: t("bookings.empty.cta"), href: "/listings" }}
          />
        ) : (
          <div className="cb-bookings-grid">
            {bookings.map((booking) => (
              <BookingFeatureCard
                key={booking.id}
                booking={booking}
                nowMs={nowMs}
                busy={busyId === booking.id}
                onCancel={(item) => void cancelBooking(item)}
              />
            ))}
          </div>
        )}
      </section>

      <section className="cb-section" aria-labelledby="cb-visits-heading">
        <div className="cb-section-head">
          <h2 id="cb-visits-heading">{t("bookings.section.visits")}</h2>
          <Link href="/dashboard/visits" className="cb-section-link">
            {t("bookings.section.visitsLink")}
          </Link>
        </div>

        {visitsLoading ? (
          <div className="cb-loading-grid" role="status" aria-label={t("bookings.visits.loading")}>
            <Skeleton height={124} />
            <Skeleton height={124} />
          </div>
        ) : visitsError ? (
          <ErrorState message={visitsError} onRetry={() => void loadVisits()} />
        ) : visits.length === 0 ? (
          <EmptyState
            title={t("bookings.visits.empty.title")}
            body={t("bookings.visits.empty.body")}
            action={{ label: t("bookings.visits.empty.cta"), href: "/listings?type=LONG_TERM" }}
          />
        ) : (
          <div className="cb-visits-list">
            {visits.map((visit) => (
              <VisitRowCard
                key={visit.id}
                visit={visit}
                nowMs={nowMs}
                busy={busyId === visit.id}
                onReschedule={(item, proposedAt) =>
                  void runVisitAction(item, `/${item.id}/request-reschedule`, { proposedAt })
                }
                onRequestCancel={(item) => void requestVisitCancel(item)}
                onAcceptProposal={(item) =>
                  void runVisitAction(item, `/${item.id}/accept-proposal`)
                }
                onRejectProposal={(item) =>
                  void runVisitAction(item, `/${item.id}/reject-proposal`)
                }
              />
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
