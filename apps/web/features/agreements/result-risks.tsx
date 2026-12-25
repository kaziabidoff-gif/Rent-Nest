import { useT } from "@/shared/i18n/provider";
import type { AnalysisResult } from "./agreements.api";
import { CopyButton, SeverityChip } from "./result-parts";

/** Each risky clause, worst first; the serious ones start open. */
export function RiskList({ risks }: { risks: AnalysisResult["risks"] }) {
  const { t } = useT();

  return (
    <div className="agr-card">
      <h3>{t("agr.risks.title")}</h3>
      {risks.length === 0 && <p className="agr-muted">{t("agr.risks.none")}</p>}
      {risks.map((risk, index) => (
        <details
          key={index}
          className={`agr-risk sev-${risk.severity}`}
          open={risk.severity === "HIGH"}
        >
          <summary>
            <SeverityChip severity={risk.severity} />
            <span>{risk.title}</span>
          </summary>
          <p>{risk.explanation}</p>
          {risk.quote && (
            <figure className="agr-quote-box">
              <figcaption>{t("agr.quote")}</figcaption>
              <blockquote className="agr-quote">{risk.quote}</blockquote>
              <p className={`agr-qstatus q-${risk.quoteStatus}`}>
                {t(`agr.quote.${risk.quoteStatus}` as never)}
              </p>
            </figure>
          )}
          {risk.suggestion && (
            <p className="agr-suggest">
              <strong>{t("agr.suggest")}: </strong>
              {risk.suggestion}
            </p>
          )}
          <CopyButton
            text={`${risk.title}\n${risk.explanation}${risk.suggestion ? `\n→ ${risk.suggestion}` : ""}`}
          />
        </details>
      ))}
    </div>
  );
}
