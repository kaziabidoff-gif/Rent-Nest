"use client";
import { formatNumber } from "../../../shared/i18n";
import { useT } from "../../../shared/i18n/provider";

export type PriceLine = {
  kind: string;
  label: string;
  unit: "HOUR" | "SESSION" | "DAY" | "NIGHT" | "FLAT" | "PERSON";
  quantity: string;
  unitAmount: string;
  amount: string;
};

/** The price breakdown from the server, one row per line. Bookings made before breakdowns existed have none. */
export function PriceLines({ lines }: { lines: PriceLine[] }) {
  const { t, lang } = useT();
  const taka = (value: string) => `৳${formatNumber(lang, Number(value))}`;
  if (!lines.length) return null;
  return (
    <dl className="price-lines" aria-label={t("price.breakdown")}>
      {lines.map((line, index) => (
        <div key={index}>
          <dt>
            {line.kind === "BASE" ? t("price.base") : line.label}
            {line.unit !== "FLAT" && (
              <small>
                {" "}
                {taka(line.unitAmount)} ×{" "}
                {t(
                  Number(line.quantity) === 1
                    ? `price.unit.${line.unit}1`
                    : `price.unit.${line.unit}`,
                  { n: formatNumber(lang, Number(line.quantity)) },
                )}
              </small>
            )}
          </dt>
          <dd>{taka(line.amount)}</dd>
        </div>
      ))}
    </dl>
  );
}
