"use client";

import { useEffect, useRef, useState } from "react";
import { formatNumber } from "../../shared/i18n";
import { useT } from "../../shared/i18n/provider";
import { Icon } from "../../shared/ui/icons/icon";
import type { AnalysisResult, Severity } from "./api";
import { buildReportText } from "./report-text";

const SEVERITY_ICON = { HIGH: "alert", MEDIUM: "info", LOW: "check" } as const;

function CopyButton({ text, label }: { text: string; label?: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="agr-copy"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        });
      }}
    >
      {done ? t("agr.copied") : (label ?? t("agr.copy"))}
    </button>
  );
}

function SeverityChip({ severity }: { severity: Severity }) {
  const { t } = useT();
  return (
    <span className={`agr-chip sev-${severity}`}>
      <Icon name={SEVERITY_ICON[severity]} size={14} />
      {t(`agr.sev.${severity}` as never)}
    </span>
  );
}

export function ResultView({ result, onAgain }: { result: AnalysisResult; onAgain: () => void }) {
  const { t, lang } = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const tr = t as unknown as (key: string, values?: Record<string, string | number>) => string;
  const count = (severity: Severity) =>
    result.risks.filter((risk) => risk.severity === severity).length;
  const money = (value: number) => `৳ ${formatNumber(lang, value)}`;
  const compareValue = (field: string, value: number | null) =>
    value === null
      ? t("agr.notStated")
      : field === "leaseMonths"
        ? formatNumber(lang, value)
        : money(value);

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

      {result.listing && result.comparison.length > 0 && (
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
                  {t("agr.compare.listing")}: {compareValue(row.field, row.listingValue)} ·{" "}
                  {t("agr.compare.agreement")}: {compareValue(row.field, row.agreementValue)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.checks.length > 0 && (
        <div className="agr-card">
          <h3>{t("agr.checks.title")}</h3>
          <p className="agr-muted">{t("agr.checks.note")}</p>
          <ul className="agr-checks">
            {result.checks.map((check) => (
              <li key={check.id}>
                <SeverityChip severity={check.severity} />
                {tr(
                  `agr.check.${check.id}`,
                  Object.fromEntries(
                    Object.entries(check.params).map(([key, value]) => [
                      key,
                      formatNumber(lang, value),
                    ]),
                  ),
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="agr-card">
        <h3>{t("agr.risks.title")}</h3>
        {result.risks.length === 0 && <p className="agr-muted">{t("agr.risks.none")}</p>}
        {result.risks.map((risk, index) => (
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

      {result.questions.length > 0 && (
        <div className="agr-card">
          <div className="agr-row">
            <h3>{t("agr.questions.title")}</h3>
            <CopyButton
              label={t("agr.copyAll")}
              text={result.questions
                .map((question, index) => `${index + 1}. ${question}`)
                .join("\n")}
            />
          </div>
          <ul className="agr-check-list">
            {result.questions.map((question, index) => (
              <li key={index}>
                <label>
                  <input
                    type="checkbox"
                    checked={ticked.has(index)}
                    onChange={() =>
                      setTicked((previous) => {
                        const next = new Set(previous);
                        if (next.has(index)) next.delete(index);
                        else next.add(index);
                        return next;
                      })
                    }
                  />
                  <span>{question}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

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
