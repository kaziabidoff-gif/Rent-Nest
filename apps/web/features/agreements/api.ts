import { apiRequest, jsonBody } from "../../shared/api/client";

export type Severity = "HIGH" | "MEDIUM" | "LOW";
export type QuoteStatus = "VERIFIED" | "NOT_FOUND" | "UNCHECKED";
export type Perspective = "TENANT" | "LANDLORD";
export type TermKey =
  | "monthlyRent"
  | "securityDeposit"
  | "advanceRent"
  | "startDate"
  | "endDate"
  | "leaseMonths"
  | "rentDueDay"
  | "noticePeriodDays"
  | "rentIncrease"
  | "lateFee"
  | "maintenance"
  | "utilities"
  | "renewal"
  | "termination"
  | "lockIn";

export type AnalysisResult = {
  isRentalAgreement: boolean;
  documentLanguage: string;
  agreementType: string;
  summary: string;
  terms: Array<{
    key: TermKey;
    value: string;
    numericValue?: number;
    unit?: string;
    quote?: string;
    quoteStatus: QuoteStatus;
  }>;
  risks: Array<{
    severity: Severity;
    category: string;
    title: string;
    explanation: string;
    quote: string;
    quoteStatus: QuoteStatus;
    suggestion: string;
  }>;
  missingClauses: Array<{ clause: string; why: string }>;
  questions: string[];
  overallRisk: Severity;
  comparison: Array<{
    field: "monthlyRent" | "securityDeposit" | "leaseMonths";
    listingValue: number;
    agreementValue: number | null;
    status: "MATCHES" | "DIFFERS" | "NOT_FOUND";
  }>;
  listing: { id: string; title: string } | null;
  checks: Array<{
    id: "depositHigh" | "advanceHigh" | "noticeShort" | "lockInLong";
    severity: Severity;
    params: Record<string, number>;
  }>;
  sourceKind: "text" | "files";
  disclaimer: string;
  model: string;
};

export type AnalyzeInput = {
  source:
    | { kind: "text"; text: string }
    | { kind: "files"; files: Array<{ mimeType: string; dataBase64: string; fileName: string }> };
  perspective: Perspective;
  outputLanguage: "en" | "bn";
  listingId?: string;
};

export function analyzeAgreement(token: string, input: AnalyzeInput, signal: AbortSignal) {
  return apiRequest<AnalysisResult>("/api/v1/agreements/analyze", token, {
    method: "POST",
    body: jsonBody(input),
    signal,
  });
}
