import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import type { AnalysisResult } from "./agreements.api";
import { SeverityChip } from "./result-parts";

/** The agreement's numbers beside the ones advertised on the listing. */
export function ListingComparison({ result }: { result: AnalysisResult }) {
  const { t, lang } = useT();
  if (!result.listing || result.comparison.length === 0) return null;

  function show(field: string, value: number | null) {
    if (value === null) return t("agr.notStated");
    if (field === "leaseMonths") return formatNumber(lang, value);
    return `৳ ${formatNumber(lang, value)}`;
  }

  return (
    <div className="agr-card">
      <h3>{t("agr.compare.title")}</h3>
      <p className="agr-muted">{result.listing.title}</p>
      <ul className="agr-compare">
        {result.comparison.map((row) => (
          <li key={row.field} className={`c-${row.status}`}>
            <strong>{t(`agr.compare.field.${row.field}` as never)}</strong>
            <span className="agr-chip">
              <Icon name={row.status === "MATCHES" ? "check" : "alert"} size={14} />
              {t(`agr.compare.${row.status}` as never)}
            </span>
            <span className="agr-muted">
              {t("agr.compare.listing")}: {show(row.field, row.listingValue)} ·{" "}
              {t("agr.compare.agreement")}: {show(row.field, row.agreementValue)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Rent & Nest's own rule-of-thumb findings. */
export function RuleChecks({ checks }: { checks: AnalysisResult["checks"] }) {
  const { t, lang } = useT();
  if (checks.length === 0) return null;
  const tr = t as unknown as (key: string, values?: Record<string, string>) => string;
  const formatted = (params: Record<string, number>) =>
    Object.fromEntries(
      Object.entries(params).map(([key, value]) => [key, formatNumber(lang, value)]),
    );

  return (
    <div className="agr-card">
      <h3>{t("agr.checks.title")}</h3>
      <p className="agr-muted">{t("agr.checks.note")}</p>
      <ul className="agr-checks">
        {checks.map((check) => (
          <li key={check.id}>
            <SeverityChip severity={check.severity} />
            {tr(`agr.check.${check.id}`, formatted(check.params))}
          </li>
        ))}
      </ul>
    </div>
  );
}
