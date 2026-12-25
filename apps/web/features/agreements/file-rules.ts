export const MAX_FILES = 6;
export const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
export const MIN_TEXT_CHARS = 200;
export const MAX_TEXT_CHARS = 60_000;
export const ACCEPTED_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
export const ACCEPT_ATTRIBUTE =
  ".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp";

export type FileProblem = "type" | "size" | "count" | null;
type Candidate = { name: string; size: number; type: string };

/** Quick client-side screening for friendly messages; the server re-checks the real bytes. */
export function screenFiles(
  existing: Candidate[],
  incoming: Candidate[],
): { accepted: Candidate[]; problem: FileProblem } {
  let problem: FileProblem = null;
  const accepted: Candidate[] = [];
  let total = existing.reduce((sum, file) => sum + file.size, 0);
  for (const file of incoming) {
    const okType = ACCEPTED_TYPES.includes(file.type) || /\.(pdf|png|jpe?g|webp)$/i.test(file.name);
    if (!okType) {
      problem ??= "type";
      continue;
    }
    if (file.size === 0 || total + file.size > MAX_TOTAL_BYTES) {
      problem ??= "size";
      continue;
    }
    if (existing.length + accepted.length >= MAX_FILES) {
      problem ??= "count";
      continue;
    }
    total += file.size;
    accepted.push(file);
  }
  return { accepted, problem };
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function textLengthState(text: string): "empty" | "short" | "ok" | "long" {
  const length = text.trim().length;
  if (length === 0) return "empty";
  if (length < MIN_TEXT_CHARS) return "short";
  return length > MAX_TEXT_CHARS ? "long" : "ok";
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read"));
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.readAsDataURL(file);
  });
}
