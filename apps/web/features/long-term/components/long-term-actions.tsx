"use client";

import { useT } from "@/shared/i18n/provider";
import { AgreementLink } from "../../agreements/agreement-link";
import { InquiryActions } from "../../inquiries/components/inquiry-actions";
import { VisitRequest } from "../../visits/components/visit-request";

/** What a customer can do with a home: ask about it, visit it and check its agreement. */
export function LongTermActions({ listingId }: { listingId: string }) {
  const { t } = useT();
  return (
    <>
      <p className="muted" role="note">
        {t("lt.noMoney")}
      </p>
      <h3>Send an inquiry</h3>
      <InquiryActions listingId={listingId} />
      <div id="visit-request" className="eyebrow" style={{ marginTop: 20 }}>
        Property visit
      </div>
      <h3>Arrange a viewing</h3>
      <VisitRequest listingId={listingId} />
      <AgreementLink listingId={listingId} />
    </>
  );
}
