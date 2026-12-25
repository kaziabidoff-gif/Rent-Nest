"use client";

import Link from "next/link";
import { useT } from "../../shared/i18n/provider";
import { Icon } from "../../shared/ui/icons/icon";

/** Entry point from a long-term listing: opens the analyzer with the listing preselected for comparison. */
export function AgreementLink({ listingId }: { listingId?: string }) {
  const { t } = useT();
  return (
    <Link
      className="agr-link"
      href={listingId ? `/dashboard/agreements?listingId=${listingId}` : "/dashboard/agreements"}
    >
      <Icon name="shield" size={18} />
      {t("agr.listing.cta")}
    </Link>
  );
}
