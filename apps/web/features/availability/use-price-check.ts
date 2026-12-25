import { useEffect, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { availabilityApi, type PriceCheck } from "./availability.api";
import type { BookingPeriod } from "./use-booking-selection";

/** Asks the server what the chosen period costs, again whenever the choice changes. */
export function usePriceCheck(
  listingId: string,
  period: BookingPeriod | null,
  guests: number,
  extraIds: string[],
) {
  const { t } = useT();
  const [priceState, setPriceState] = useState<{ key: string; value: PriceCheck } | null>(null);

  // The price answers one specific request; "checking" is simply "no answer for the current request yet".
  const priceKey = period
    ? `${period.startAt}|${period.endAt}|${guests}|${extraIds.join(",")}`
    : null;
  useEffect(() => {
    if (!period || !priceKey) return;
    const controller = new AbortController();
    availabilityApi
      .price(
        listingId,
        { ...period, guestCount: guests, extraChargeIds: extraIds },
        controller.signal,
      )
      .then((value) => setPriceState({ key: priceKey, value }))
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const reason = cause instanceof Error ? cause.message : t("avail.unavailable");
        setPriceState({ key: priceKey, value: { available: false, reason } });
      });
    return () => controller.abort();
  }, [listingId, period, priceKey, guests, extraIds, t]);

  const price = priceState && priceState.key === priceKey ? priceState.value : null;
  return { price, checking: !!priceKey && !price, reset: () => setPriceState(null) };
}
