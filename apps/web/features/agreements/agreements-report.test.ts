import test from "node:test";
import assert from "node:assert/strict";
import { MAX_TOTAL_BYTES, screenFiles, textLengthState } from "./file-rules";
import { buildReportText } from "./report-text";
import type { AnalysisResult } from "./agreements.api";

test("screenFiles rejects wrong types, oversize totals and too many files", () => {
  const pdf = { name: "lease.pdf", size: 1000, type: "application/pdf" };
  assert.equal(screenFiles([], [pdf]).accepted.length, 1);
  assert.equal(
    screenFiles([], [{ name: "a.exe", size: 5, type: "application/x-msdownload" }]).problem,
    "type",
  );
  assert.equal(screenFiles([{ ...pdf, size: MAX_TOTAL_BYTES - 10 }], [pdf]).problem, "size");
  assert.equal(screenFiles([], [{ ...pdf, size: 0 }]).problem, "size");
  const many = screenFiles(Array(6).fill(pdf), [pdf]);
  assert.equal(many.problem, "count");
  assert.equal(many.accepted.length, 0);
  assert.equal(screenFiles([], [{ name: "scan.JPG", size: 10, type: "" }]).accepted.length, 1);
});

test("textLengthState", () => {
  assert.equal(textLengthState("  "), "empty");
  assert.equal(textLengthState("a".repeat(50)), "short");
  assert.equal(textLengthState("a".repeat(500)), "ok");
  assert.equal(textLengthState("a".repeat(60_001)), "long");
});

test("report text includes the main sections", () => {
  const result = {
    overallRisk: "HIGH",
    summary: "S",
    terms: [{ key: "monthlyRent", value: "BDT 30,000", quoteStatus: "UNCHECKED" }],
    comparison: [],
    listing: null,
    risks: [
      {
        severity: "HIGH",
        title: "T",
        explanation: "E",
        quote: "Q",
        quoteStatus: "VERIFIED",
        suggestion: "G",
        category: "x",
      },
    ],
    missingClauses: [],
    questions: ["Why?"],
    disclaimer: "D",
  } as unknown as AnalysisResult;
  const text = buildReportText(result, (key) => `<${key}>`);
  assert.match(text, /<agr.risk.HIGH>/);
  assert.match(text, /<agr.term.monthlyRent>: BDT 30,000/);
  assert.match(text, /"Q"/);
  assert.match(text, /1\. Why\?/);
  assert.ok(text.endsWith("D"));
});
