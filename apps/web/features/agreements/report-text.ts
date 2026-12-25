import type { AnalysisResult } from "./agreements.api";

type Translate = (key: string, values?: Record<string, string | number>) => string;

/** Plain-text version of the report for Copy. `t` is the UI translator, so the copy matches the screen language. */
export function buildReportText(result: AnalysisResult, t: Translate): string {
  const out: string[] = [];
  out.push(
    t("agr.result.title"),
    `${t("agr.overall")}: ${t(`agr.risk.${result.overallRisk}`)}`,
    "",
    t("agr.summary"),
    result.summary,
  );
  if (result.terms.length) {
    out.push("", t("agr.terms"));
    for (const term of result.terms) out.push(`- ${t(`agr.term.${term.key}`)}: ${term.value}`);
  }
  if (result.comparison.length && result.listing) {
    out.push("", `${t("agr.compare.title")} (${result.listing.title})`);
    for (const row of result.comparison)
      out.push(
        `- ${t(`agr.compare.field.${row.field}`)}: ${t(`agr.compare.${row.status}`)} (${t("agr.compare.listing")} ${row.listingValue}; ${t("agr.compare.agreement")} ${row.agreementValue ?? t("agr.notStated")})`,
      );
  }
  if (result.risks.length) {
    out.push("", t("agr.risks.title"));
    result.risks.forEach((risk, index) => {
      out.push(
        `${index + 1}. [${t(`agr.sev.${risk.severity}`)}] ${risk.title}`,
        `   ${risk.explanation}`,
      );
      if (risk.quote) out.push(`   "${risk.quote}"`);
      if (risk.suggestion) out.push(`   → ${risk.suggestion}`);
    });
  }
  if (result.missingClauses.length) {
    out.push("", t("agr.missing.title"));
    for (const item of result.missingClauses)
      out.push(`- ${item.clause}${item.why ? `: ${item.why}` : ""}`);
  }
  if (result.questions.length) {
    out.push("", t("agr.questions.title"));
    result.questions.forEach((question, index) => out.push(`${index + 1}. ${question}`));
  }
  out.push("", result.disclaimer);
  return out.join("\n");
}
