import { Prisma, type DurationUnit, type ExtraChargeType, type PricingUnit } from "@prisma/client";
import { calculateDurationUnits } from "../bookings/bookings.rules";

export type QuoteUnit = "HOUR" | "SESSION" | "DAY" | "NIGHT" | "FLAT" | "PERSON";
export type QuoteLine = {
  kind: "BASE" | "EXTRA";
  label: string;
  unit: QuoteUnit;
  quantity: Prisma.Decimal;
  unitAmount: Prisma.Decimal;
  amount: Prisma.Decimal;
};
export type QuoteExtra = {
  id: string;
  name: string;
  amount: Prisma.Decimal | string;
  chargeType: ExtraChargeType;
  isMandatory: boolean;
};
export type QuoteInput = {
  price: Prisma.Decimal | string;
  /** Experiences: the price is for one guest, whatever the length. */
  perPerson?: boolean;
  pricingUnit: PricingUnit;
  durationUnit: DurationUnit;
  sessionDurationMinutes: number | null;
  startAt: Date;
  endAt: Date;
  guestCount: number;
  extras: QuoteExtra[];
  /** Optional extras the guest chose. Mandatory extras are always added. */
  chosenExtraIds: readonly string[];
};

export class QuoteError extends Error {
  constructor(
    public code: "INVALID_SESSION_LENGTH" | "UNKNOWN_EXTRA_CHARGE",
    message: string,
  ) {
    super(message);
  }
}

const MINUTE_MS = 60_000;

function baseQuantity(
  input: QuoteInput,
  minutes: Prisma.Decimal,
): { unit: QuoteUnit; quantity: Prisma.Decimal } {
  if (input.perPerson) return { unit: "PERSON", quantity: new Prisma.Decimal(input.guestCount) };
  if (input.pricingUnit === "SESSION") {
    const sessions = input.sessionDurationMinutes
      ? minutes.div(input.sessionDurationMinutes)
      : null;
    if (!sessions?.isInteger())
      throw new QuoteError(
        "INVALID_SESSION_LENGTH",
        "The selected time does not match this listing's session length.",
      );
    return { unit: "SESSION", quantity: sessions };
  }
  if (input.pricingUnit === "HOUR") return { unit: "HOUR", quantity: minutes.div(60) };
  // Per-day listings saved before the unit check may still be booked by the hour; part of a day costs one day.
  if (input.durationUnit === "HOUR") return { unit: "DAY", quantity: minutes.div(24 * 60).ceil() };
  return {
    unit: input.durationUnit,
    quantity: new Prisma.Decimal(
      calculateDurationUnits(input.startAt, input.endAt, input.durationUnit),
    ),
  };
}

/** The one place a booking price is worked out: the price check and the saved booking both use it. */
export function quote(input: QuoteInput): { lines: QuoteLine[]; total: Prisma.Decimal } {
  const known = new Set(input.extras.map((extra) => extra.id));
  if (input.chosenExtraIds.some((id) => !known.has(id)))
    throw new QuoteError(
      "UNKNOWN_EXTRA_CHARGE",
      "An extra you chose is no longer offered. Reload the page and choose again.",
    );

  const minutes = new Prisma.Decimal(input.endAt.getTime() - input.startAt.getTime()).div(
    MINUTE_MS,
  );
  const line = (
    kind: QuoteLine["kind"],
    label: string,
    unit: QuoteUnit,
    quantity: Prisma.Decimal,
    rate: Prisma.Decimal | string,
  ): QuoteLine => {
    const unitAmount = new Prisma.Decimal(rate);
    return {
      kind,
      label,
      unit,
      quantity,
      unitAmount,
      amount: quantity.mul(unitAmount).toDecimalPlaces(2),
    };
  };

  const base = baseQuantity(input, minutes);
  const lines = [line("BASE", "Base price", base.unit, base.quantity, input.price)];
  for (const extra of input.extras) {
    if (!extra.isMandatory && !input.chosenExtraIds.includes(extra.id)) continue;
    if (extra.chargeType === "PER_HOUR")
      lines.push(line("EXTRA", extra.name, "HOUR", minutes.div(60), extra.amount));
    else if (extra.chargeType === "PER_PERSON")
      lines.push(
        line("EXTRA", extra.name, "PERSON", new Prisma.Decimal(input.guestCount), extra.amount),
      );
    else lines.push(line("EXTRA", extra.name, "FLAT", new Prisma.Decimal(1), extra.amount));
  }
  return { lines, total: lines.reduce((sum, item) => sum.add(item.amount), new Prisma.Decimal(0)) };
}

export function serializeQuoteLine(
  line: Pick<QuoteLine, "label"> & {
    kind: string;
    unit: string;
    quantity: Prisma.Decimal;
    unitAmount: Prisma.Decimal;
    amount: Prisma.Decimal;
  },
) {
  return {
    kind: line.kind,
    label: line.label,
    unit: line.unit,
    quantity: line.quantity.toString(),
    unitAmount: line.unitAmount.toFixed(2),
    amount: line.amount.toFixed(2),
  };
}
