"use client";

import { useT } from "../../../shared/i18n/provider";
import { formatTaka } from "../payments-api";
import { TestModeNote } from "./test-mode-note";

type Props = { payment: { paid: string; refund: string | null; refundSent: boolean } };

/** What was paid for a booking, and what is going back. */
export function PaymentFacts({ payment }: Props) {
  const { t, lang } = useT();
  return (
    <>
      <p>
        {t("pay.paid")}: <strong>{formatTaka(lang, payment.paid)}</strong>
        {payment.refund && (
          <>
            {" "}
            · {t("pay.refund")}: <strong>{formatTaka(lang, payment.refund)}</strong>
            {!payment.refundSent && ` (${t("pay.refundPending")})`}
          </>
        )}
      </p>
      <TestModeNote />
    </>
  );
}
