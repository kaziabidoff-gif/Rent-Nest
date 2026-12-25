"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";
import { coverImageUrl } from "../../listings/listing-format";
import {
  canCustomerRequestReschedule,
  canCustomerRequestVisitCancel,
  dhakaInputMin,
  formatDhakaDateTime,
  formatLocationLine,
  latestVisitMessage,
  toIsoDhaka,
  visitStatusKey,
  visitStatusTone,
} from "../customer-bookings.helpers";
import type { CustomerVisit } from "../customer-bookings.types";

type VisitRowCardProps = {
  visit: CustomerVisit;
  nowMs: number;
  busy: boolean;
  onReschedule: (visit: CustomerVisit, proposedIso: string) => void;
  onRequestCancel: (visit: CustomerVisit) => void;
  onAcceptProposal: (visit: CustomerVisit) => void;
  onRejectProposal: (visit: CustomerVisit) => void;
};

export function VisitRowCard({
  visit,
  nowMs,
  busy,
  onReschedule,
  onRequestCancel,
  onAcceptProposal,
  onRejectProposal,
}: VisitRowCardProps) {
  const { t, lang } = useT();
  const [editingTime, setEditingTime] = useState(false);
  const [nextTime, setNextTime] = useState("");
  const [timeError, setTimeError] = useState("");

  const cover = coverImageUrl(visit.inquiry.listing.media);
  const statusKey = visitStatusKey(visit.status);
  const statusText = statusKey ? t(statusKey) : visit.status.replaceAll("_", " ");
  const tone = visitStatusTone(visit.status);
  const hostMessage = latestVisitMessage(visit);
  const canReschedule = canCustomerRequestReschedule(visit, nowMs);
  const canCancel = canCustomerRequestVisitCancel(visit, nowMs);
  const isProposed = visit.status === "RESCHEDULE_PROPOSED";

  function submitReschedule(event: React.FormEvent) {
    event.preventDefault();
    const iso = toIsoDhaka(nextTime);
    if (!iso || new Date(iso).getTime() <= Date.now()) {
      setTimeError(t("visits.invalidTime"));
      return;
    }
    setTimeError("");
    setEditingTime(false);
    setNextTime("");
    onReschedule(visit, iso);
  }

  return (
    <article className="cb-visit-card">
      <div className="cb-visit-top">
        <Link
          href={`/visits/${visit.id}`}
          className="cb-visit-thumb"
          aria-label={visit.inquiry.listing.title}
        >
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- covers can be external https URLs or signed R2 URLs
            <img src={cover} alt="" loading="lazy" />
          ) : (
            <SymbolIcon name="rent" size={28} />
          )}
        </Link>

        <div className="cb-visit-info">
          <div className="cb-visit-status-row">
            <span className={`cb-status-pill is-${tone}`}>{statusText}</span>
          </div>
          <h3>
            <Link href={`/visits/${visit.id}`}>{visit.inquiry.listing.title}</Link>
          </h3>
          <p className="cb-meta-line">
            <SymbolIcon name="pin" size={15} />
            <span>{formatLocationLine(visit.inquiry.listing)}</span>
          </p>
          {visit.inquiry.listing.address && (
            <p className="cb-meta-line cb-address-line">
              <span>
                {t("visits.address")}: {visit.inquiry.listing.address}
              </span>
            </p>
          )}
          <p className="cb-meta-line">
            <SymbolIcon name="clock" size={15} />
            <span>
              {t("visits.scheduled")}: {formatDhakaDateTime(lang, visit.scheduledAt)}
            </span>
          </p>
        </div>
      </div>

      {visit.proposedAt && (isProposed || visit.status === "RESCHEDULE_REQUESTED") && (
        <div className={`cb-visit-callout${isProposed ? " is-proposal" : ""}`}>
          <p className="cb-callout-title">
            {isProposed ? t("visits.proposed") : t("visits.requestedNew")}:{" "}
            <strong>{formatDhakaDateTime(lang, visit.proposedAt)}</strong>
          </p>
          {isProposed && hostMessage && (
            <p className="cb-callout-note">
              {t("visits.hostMessage")}: {hostMessage}
            </p>
          )}
        </div>
      )}

      {!isProposed && hostMessage && (
        <div className="cb-visit-callout">
          <p className="cb-callout-note">
            {t("visits.hostMessage")}: {hostMessage}
          </p>
        </div>
      )}

      {visit.status === "RESCHEDULE_REQUESTED" && (
        <p className="cb-waiting-note">{t("visits.waiting.reschedule")}</p>
      )}
      {visit.status === "CANCELLATION_REQUESTED" && (
        <p className="cb-waiting-note">{t("visits.waiting.cancellation")}</p>
      )}

      {editingTime && canReschedule && (
        <form className="cb-reschedule-form" onSubmit={submitReschedule}>
          <label>
            <span>{t("visits.newTimeLabel")}</span>
            <input
              type="datetime-local"
              value={nextTime}
              min={dhakaInputMin(nowMs)}
              required
              onChange={(event) => {
                setNextTime(event.target.value);
                if (timeError) setTimeError("");
              }}
            />
          </label>
          {timeError && (
            <p className="cb-inline-error" role="alert">
              {timeError}
            </p>
          )}
          <div className="cb-reschedule-actions">
            <button type="submit" className="button" disabled={busy}>
              {t("visits.sendReschedule")}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setEditingTime(false);
                setTimeError("");
              }}
            >
              {t("visits.closeReschedule")}
            </button>
          </div>
        </form>
      )}

      <div className="cb-visit-actions">
        {isProposed && (
          <>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => onAcceptProposal(visit)}
            >
              {t("visits.acceptProposal")}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => onRejectProposal(visit)}
            >
              {t("visits.keepCurrent")}
            </button>
          </>
        )}

        {canReschedule && !editingTime && (
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => setEditingTime(true)}
          >
            {t("visits.changeTime")}
          </button>
        )}

        {canCancel && (
          <button
            type="button"
            className="button secondary cb-cancel-btn"
            disabled={busy}
            onClick={() => onRequestCancel(visit)}
          >
            {t("visits.requestCancel")}
          </button>
        )}

        <Link href={`/visits/${visit.id}`} className="cb-detail-link">
          {t("visits.details")}
        </Link>
      </div>
    </article>
  );
}
