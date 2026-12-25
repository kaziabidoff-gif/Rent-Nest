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

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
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

/** Validates the whole request before anything is sent to Gemini. Never echoes document content in errors. */
export function parseAnalyzeRequest(body: unknown): AnalyzeRequest {
  const input =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : invalid("The request body must be a JSON object.");
  const perspective = input.perspective === undefined ? "TENANT" : input.perspective;
  if (!PERSPECTIVES.includes(perspective as Perspective))
    invalid("Perspective must be TENANT or LANDLORD.", "perspective");
  const outputLanguage = input.outputLanguage === undefined ? "en" : input.outputLanguage;
  if (!OUTPUT_LANGUAGES.includes(outputLanguage as OutputLanguage))
    invalid("Output language must be en or bn.", "outputLanguage");
  let listingId: string | undefined;
  if (input.listingId !== undefined && input.listingId !== null && input.listingId !== "") {
    if (typeof input.listingId !== "string" || !uuidPattern.test(input.listingId))
      invalid("listingId must be a valid id.", "listingId");
    listingId = input.listingId;
  }

  const rawSource =
    input.source && typeof input.source === "object" && !Array.isArray(input.source)
      ? (input.source as Record<string, unknown>)
      : invalid("Add the agreement text or at least one file.", "source");
  let source: AgreementSource;
  if (rawSource.kind === "text") {
    if (typeof rawSource.text !== "string")
      invalid("The agreement text must be text.", "source.text");
    if (rawSource.text.length > MAX_TEXT_CHARS * 2)
      invalid(
        `The agreement text is too long (limit ${MAX_TEXT_CHARS.toLocaleString("en-US")} characters).`,
        "source.text",
      );
    const text = normalizeText(rawSource.text);
    if (text.length < MIN_TEXT_CHARS)
      invalid(
        `The text is too short to analyse (at least ${MIN_TEXT_CHARS} characters).`,
        "source.text",
      );
    if (text.length > MAX_TEXT_CHARS)
      invalid(
        `The agreement text is too long (limit ${MAX_TEXT_CHARS.toLocaleString("en-US")} characters).`,
        "source.text",
      );
    source = { kind: "text", text };
  } else if (rawSource.kind === "files") {
    if (!Array.isArray(rawSource.files) || rawSource.files.length === 0)
      invalid("Add at least one file.", "source.files");
    if (rawSource.files.length > MAX_FILES)
      invalid(`Add at most ${MAX_FILES} files.`, "source.files");
    const files = rawSource.files.map(parseFile);
    if (files.reduce((sum, file) => sum + file.bytes, 0) > MAX_TOTAL_BYTES)
      throw new AgreementError(
        413,
        "PAYLOAD_TOO_LARGE",
        "The files are larger than the 10 MB limit.",
      );
    source = { kind: "files", files };
  } else invalid("Source kind must be text or files.", "source.kind");

  return {
    source,
    perspective: perspective as Perspective,
    outputLanguage: outputLanguage as OutputLanguage,
    listingId,
  };
}
