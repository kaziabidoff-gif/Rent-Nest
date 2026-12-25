import { AgreementError } from "./agreements.errors";

export const SEVERITIES = ["HIGH", "MEDIUM", "LOW"] as const;
export type Severity = (typeof SEVERITIES)[number];
export const TERM_KEYS = [
  "monthlyRent",
  "securityDeposit",
  "advanceRent",
  "startDate",
  "endDate",
  "leaseMonths",
  "rentDueDay",
  "noticePeriodDays",
  "rentIncrease",
  "lateFee",
  "maintenance",
  "utilities",
  "renewal",
  "termination",
  "lockIn",
] as const;
export type TermKey = (typeof TERM_KEYS)[number];
export const RISK_CATEGORIES = [
  "deposit",
  "rent",
  "termination",
  "notice",
  "maintenance",
  "entry",
  "subletting",
  "renewal",
  "penalties",
  "utilities",
  "other",
] as const;
const UNITS = ["BDT", "months", "days", "percent"] as const;
const LANGUAGES = ["en", "bn", "mixed", "unknown"] as const;
export type QuoteStatus = "VERIFIED" | "NOT_FOUND" | "UNCHECKED";
export type Unit = (typeof UNITS)[number];

export type Term = {
  key: TermKey;
  value: string;
  numericValue?: number;
  unit?: Unit;
  quote?: string;
  quoteStatus: QuoteStatus;
};
export type Risk = {
  severity: Severity;
  category: string;
  title: string;
  explanation: string;
  quote: string;
  quoteStatus: QuoteStatus;
  suggestion: string;
};
export type MissingClause = { clause: string; why: string };
export type AnalysisCore = {
  isRentalAgreement: boolean;
  documentLanguage: (typeof LANGUAGES)[number];
  agreementType: string;
  summary: string;
  terms: Term[];
  risks: Risk[];
  missingClauses: MissingClause[];
  questions: string[];
};

const MAX = {
  summary: 1500,
  type: 80,
  value: 300,
  quote: 500,
  title: 140,
  explanation: 700,
  suggestion: 500,
  clause: 140,
  why: 400,
  question: 300,
};
const LIMITS = { terms: TERM_KEYS.length, risks: 12, missing: 8, questions: 10 };

/** Collapses whitespace and unifies quote/dash styles so a quote can be located in the original text. */
export function squash(value: string) {
  return value
    .toLowerCase()
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function str(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  // eslint-disable-next-line no-control-regex
  const clean = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function quoteStatus(quote: string, sourceText: string | undefined): QuoteStatus {
  if (!quote) return "UNCHECKED";
  if (sourceText === undefined) return "UNCHECKED";
  return squash(sourceText).includes(squash(quote).replace(/^[.…\s]+|[.…\s]+$/g, ""))
    ? "VERIFIED"
    : "NOT_FOUND";
}

/** Pulls the JSON object out of the model reply, tolerating markdown fences or a short preamble. */
export function extractJson(raw: string): unknown {
  const text = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start)
    throw new AgreementError(
      502,
      "AI_ANALYSIS_FAILED",
      "The AI reply could not be read. Please try again.",
    );
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new AgreementError(
      502,
      "AI_ANALYSIS_FAILED",
      "The AI reply could not be read. Please try again.",
    );
  }
}

/** The server decides the overall risk from validated findings; the model's opinion is never used. */
export function overallRisk(risks: Pick<Risk, "severity">[]): Severity {
  const high = risks.filter((risk) => risk.severity === "HIGH").length;
  const medium = risks.filter((risk) => risk.severity === "MEDIUM").length;
  if (high > 0 || medium >= 3) return "HIGH";
  return medium > 0 ? "MEDIUM" : "LOW";
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** The objects in a list; anything else the model put there is dropped. */
function list(value: unknown) {
  return Array.isArray(value) ? value.filter(isObject) : [];
}

function failed(message: string): never {
  throw new AgreementError(502, "AI_ANALYSIS_FAILED", message);
}

function parseTerms(value: unknown, sourceText: string | undefined): Term[] {
  const seen = new Set<string>();
  const terms: Term[] = [];
  for (const item of list(value)) {
    const key = item.key as TermKey;
    if (!TERM_KEYS.includes(key) || seen.has(key)) continue;
    const value = str(item.value, MAX.value);
    if (!value || /^(not stated|none|n\/a|unknown)\.?$/i.test(value)) continue;
    seen.add(key);
    const quote = str(item.quote, MAX.quote);
    const numeric =
      typeof item.numericValue === "number" &&
      Number.isFinite(item.numericValue) &&
      item.numericValue >= 0 &&
      item.numericValue <= 1_000_000_000
        ? item.numericValue
        : undefined;
    const unit = UNITS.includes(item.unit as never) ? (item.unit as Unit) : undefined;
    terms.push({
      key,
      value,
      ...(numeric !== undefined && unit ? { numericValue: numeric, unit } : {}),
      ...(quote ? { quote } : {}),
      quoteStatus: quoteStatus(quote, sourceText),
    });
    if (terms.length >= LIMITS.terms) break;
  }
  return terms;
}

/** Worst first. */
function parseRisks(value: unknown, sourceText: string | undefined): Risk[] {
  const risks: Risk[] = [];
  for (const item of list(value)) {
    const severity = SEVERITIES.includes(item.severity as never)
      ? (item.severity as Severity)
      : null;
    const title = str(item.title, MAX.title);
    const explanation = str(item.explanation, MAX.explanation);
    if (!severity || !title || !explanation) continue;
    const quote = str(item.quote, MAX.quote);
    const category = RISK_CATEGORIES.includes(item.category as never)
      ? (item.category as string)
      : "other";
    risks.push({
      severity,
      category,
      title,
      explanation,
      quote,
      quoteStatus: quoteStatus(quote, sourceText),
      suggestion: str(item.suggestion, MAX.suggestion),
    });
    if (risks.length >= LIMITS.risks) break;
  }
  const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;
  risks.sort((a, b) => rank[a.severity] - rank[b.severity]);
  return risks;
}

function parseMissingClauses(value: unknown): MissingClause[] {
  return list(value)
    .map((item) => ({ clause: str(item.clause, MAX.clause), why: str(item.why, MAX.why) }))
    .filter((item) => item.clause)
    .slice(0, LIMITS.missing);
}

function parseQuestions(value: unknown) {
  return (Array.isArray(value) ? value : [])
    .map((item) => str(item, MAX.question))
    .filter(Boolean)
    .slice(0, LIMITS.questions);
}

/** Validates and clamps model output (treated as untrusted). `sourceText` enables quote verification. */
export function validateModelOutput(raw: string, sourceText?: string): AnalysisCore {
  const data = extractJson(raw);
  if (!isObject(data)) failed("The AI reply was not in the expected format. Please try again.");

  const documentLanguage = LANGUAGES.includes(data.documentLanguage as never)
    ? (data.documentLanguage as (typeof LANGUAGES)[number])
    : "unknown";
  const isRentalAgreement = data.isRentalAgreement === true;
  const summary = str(data.summary, MAX.summary);
  if (isRentalAgreement && !summary) failed("The AI reply was incomplete. Please try again.");

  const header = {
    isRentalAgreement,
    documentLanguage,
    agreementType: str(data.agreementType, MAX.type),
    summary,
  };
  // Findings about a document that is not a rental agreement would only mislead.
  if (!isRentalAgreement)
    return { ...header, terms: [], risks: [], missingClauses: [], questions: [] };
  return {
    ...header,
    terms: parseTerms(data.terms, sourceText),
    risks: parseRisks(data.risks, sourceText),
    missingClauses: parseMissingClauses(data.missingClauses),
    questions: parseQuestions(data.questions),
  };
}
