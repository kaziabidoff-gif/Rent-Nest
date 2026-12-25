import { isStrictUuid } from "../../core/uuid";
import { AgreementError } from "./agreements.errors";

export const PERSPECTIVES = ["TENANT", "LANDLORD"] as const;
export const OUTPUT_LANGUAGES = ["en", "bn"] as const;
export type Perspective = (typeof PERSPECTIVES)[number];
export type OutputLanguage = (typeof OUTPUT_LANGUAGES)[number];

export const MIN_TEXT_CHARS = 200;
export const MAX_TEXT_CHARS = 60_000;
export const MAX_FILES = 6;
export const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
/** Largest JSON body the route accepts: 10 MB of files as base64 plus overhead. */
export const MAX_BODY_BYTES = 16 * 1024 * 1024;

export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;
export type AllowedMime = (typeof ALLOWED_MIME_TYPES)[number];

export type AgreementFile = { mimeType: AllowedMime; dataBase64: string; bytes: number };
export type AgreementSource =
  { kind: "text"; text: string } | { kind: "files"; files: AgreementFile[] };
export type AnalyzeRequest = {
  source: AgreementSource;
  perspective: Perspective;
  outputLanguage: OutputLanguage;
  listingId?: string;
};

const base64Pattern = /^[A-Za-z0-9+/]+={0,2}$/;

/** Identifies a file by its first bytes, never by its name or the browser-supplied type. */
export function sniffMime(bytes: Uint8Array): AllowedMime | null {
  const startsWith = (...signature: number[]) =>
    signature.every((value, index) => bytes[index] === value);
  if (startsWith(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (startsWith(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (
    startsWith(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
    return "image/webp";
  return null;
}

/** Removes control characters and collapses runs of spaces/blank lines so the model sees clean text. */
export function normalizeText(value: string) {
  return (
    value
      .replace(/\r\n?/g, "\n")
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .replace(/[ \t\u00A0]+/g, " ")
      .replace(/ ?\n ?/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

function invalid(message: string, field?: string): never {
  throw new AgreementError(
    400,
    "VALIDATION_ERROR",
    message,
    field ? [{ field, message }] : undefined,
  );
}

function parseFile(raw: unknown, index: number): AgreementFile {
  const item =
    raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  const data =
    typeof item?.dataBase64 === "string"
      ? item.dataBase64.replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "")
      : "";
  if (!data) invalid(`File ${index + 1} is empty.`, "source.files");
  if (data.length > Math.ceil(MAX_TOTAL_BYTES / 3) * 4 + 8)
    throw new AgreementError(
      413,
      "PAYLOAD_TOO_LARGE",
      "The files are larger than the 10 MB limit.",
    );
  if (data.length % 4 !== 0 || !base64Pattern.test(data))
    invalid(`File ${index + 1} is not valid base64 data.`, "source.files");
  const bytes = Buffer.from(data, "base64");
  if (bytes.length === 0) invalid(`File ${index + 1} is empty.`, "source.files");
  const mimeType = sniffMime(bytes);
  if (!mimeType)
    throw new AgreementError(
      415,
      "UNSUPPORTED_FILE_TYPE",
      `File ${index + 1} is not a PDF, PNG, JPEG or WEBP file.`,
    );
  return { mimeType, dataBase64: data, bytes: bytes.length };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** The value or its default, rejected unless it is one of the allowed choices. */
function parseChoice<T extends string>(
  value: unknown,
  choices: readonly T[],
  fallback: T,
  message: string,
  field: string,
): T {
  const choice = value === undefined ? fallback : value;
  if (!choices.includes(choice as T)) invalid(message, field);
  return choice as T;
}

function parseListingId(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !isStrictUuid(value))
    invalid("listingId must be a valid id.", "listingId");
  return value;
}

function tooLong(): never {
  invalid(
    `The agreement text is too long (limit ${MAX_TEXT_CHARS.toLocaleString("en-US")} characters).`,
    "source.text",
  );
}

function parseTextSource(raw: unknown): AgreementSource {
  if (typeof raw !== "string") invalid("The agreement text must be text.", "source.text");
  // Checked before cleaning too, so a huge paste is refused without processing it.
  if (raw.length > MAX_TEXT_CHARS * 2) tooLong();
  const text = normalizeText(raw);
  if (text.length < MIN_TEXT_CHARS)
    invalid(
      `The text is too short to analyse (at least ${MIN_TEXT_CHARS} characters).`,
      "source.text",
    );
  if (text.length > MAX_TEXT_CHARS) tooLong();
  return { kind: "text", text };
}

function parseFileSource(raw: unknown): AgreementSource {
  if (!Array.isArray(raw) || raw.length === 0) invalid("Add at least one file.", "source.files");
  if (raw.length > MAX_FILES) invalid(`Add at most ${MAX_FILES} files.`, "source.files");
  const files = raw.map(parseFile);
  if (files.reduce((sum, file) => sum + file.bytes, 0) > MAX_TOTAL_BYTES)
    throw new AgreementError(
      413,
      "PAYLOAD_TOO_LARGE",
      "The files are larger than the 10 MB limit.",
    );
  return { kind: "files", files };
}

function parseSource(raw: unknown): AgreementSource {
  if (!isObject(raw)) invalid("Add the agreement text or at least one file.", "source");
  if (raw.kind === "text") return parseTextSource(raw.text);
  if (raw.kind === "files") return parseFileSource(raw.files);
  invalid("Source kind must be text or files.", "source.kind");
}

/** Validates the whole request before anything is sent to Gemini. Never echoes document content in errors. */
export function parseAnalyzeRequest(body: unknown): AnalyzeRequest {
  if (!isObject(body)) invalid("The request body must be a JSON object.");
  const perspective = parseChoice(
    body.perspective,
    PERSPECTIVES,
    "TENANT",
    "Perspective must be TENANT or LANDLORD.",
    "perspective",
  );
  const outputLanguage = parseChoice(
    body.outputLanguage,
    OUTPUT_LANGUAGES,
    "en",
    "Output language must be en or bn.",
    "outputLanguage",
  );
  const listingId = parseListingId(body.listingId);
  const source = parseSource(body.source);
  return { source, perspective, outputLanguage, listingId };
}
