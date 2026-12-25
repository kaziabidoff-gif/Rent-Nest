"use client";

import { useEffect, useRef } from "react";
import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import type { AnalysisResult, Severity } from "./agreements.api";
import { buildReportText } from "./report-text";
import { ListingComparison, RuleChecks } from "./result-checks";
import { CopyButton, SeverityChip } from "./result-parts";
import { QuestionList } from "./result-questions";
import { RiskList } from "./result-risks";

export function ResultView({ result, onAgain }: { result: AnalysisResult; onAgain: () => void }) {
  const { t, lang } = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const tr = t as unknown as (key: string, values?: Record<string, string | number>) => string;
  const count = (severity: Severity) =>
    result.risks.filter((risk) => risk.severity === severity).length;

  if (!result.isRentalAgreement) {
    return (
      <section className="agr-card agr-result" aria-labelledby="agr-result-h">
        <h2 id="agr-result-h" ref={heading} tabIndex={-1}>
          {t("agr.notAgreement.title")}
        </h2>
        <p>{t("agr.notAgreement.body")}</p>
        {result.summary && <blockquote className="agr-quote">{result.summary}</blockquote>}
        <div className="agr-actions">
          <button type="button" className="button" onClick={onAgain}>
            {t("agr.again")}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="agr-result" aria-labelledby="agr-result-h">
      <div className={`agr-card agr-verdict v-${result.overallRisk}`}>
        <p className="agr-eyebrow">
          {t("agr.result.title")}
          {result.agreementType ? ` · ${result.agreementType}` : ""}
        </p>
        <h2 id="agr-result-h" ref={heading} tabIndex={-1}>
          <SeverityChip severity={result.overallRisk} />
          <span className="agr-verdict-text">{t(`agr.risk.${result.overallRisk}` as never)}</span>
        </h2>
        <p className="agr-takeaway">{t(`agr.verdict.${result.overallRisk}` as never)}</p>
        <p className="agr-counts">
          {t("agr.counts", {
            high: formatNumber(lang, count("HIGH")),
            medium: formatNumber(lang, count("MEDIUM")),
            low: formatNumber(lang, count("LOW")),
          })}
        </p>
        <p className="agr-disclaimer">{t("agr.disclaimer")}</p>
      </div>

      <div className="agr-card">
        <h3>{t("agr.summary")}</h3>
        <p className="agr-summary">{result.summary}</p>
      </div>

      {result.terms.length > 0 && (
        <div className="agr-card">
          <h3>{t("agr.terms")}</h3>
          <dl className="agr-terms">
            {result.terms.map((term) => (
              <div key={term.key}>
                <dt>{t(`agr.term.${term.key}` as never)}</dt>
                <dd>{term.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <ListingComparison result={result} />

      <RuleChecks checks={result.checks} />

      <RiskList risks={result.risks} />

      {result.missingClauses.length > 0 && (
        <div className="agr-card">
          <h3>{t("agr.missing.title")}</h3>
          <ul className="agr-list">
            {result.missingClauses.map((item, index) => (
              <li key={index}>
                <strong>{item.clause}</strong>
                {item.why ? <span className="agr-muted"> — {item.why}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      <QuestionList questions={result.questions} />

      <div className="agr-actions no-print">
        <CopyButton label={t("agr.copyReport")} text={buildReportText(result, tr)} />
        <button type="button" className="button secondary" onClick={() => window.print()}>
          {t("agr.print")}
        </button>
        <button type="button" className="button" onClick={onAgain}>
          {t("agr.again")}
        </button>
      </div>
    </section>
  );
}
