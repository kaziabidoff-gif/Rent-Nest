export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

const modelNamePattern = /^[a-zA-Z0-9.-]{1,100}$/;

export function readGeminiApiKey(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = env.GEMINI_API_KEY?.trim() ?? "";
  const unquoted = raw.replace(
    /^(?:"([\s\S]*)"|'([\s\S]*)')$/,
    (_match, doubleQuoted: string | undefined, singleQuoted: string | undefined) =>
      doubleQuoted ?? singleQuoted ?? "",
  );
  return unquoted.trim() || null;
}

export function geminiModel(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.GEMINI_MODEL?.trim();
  return configured && modelNamePattern.test(configured) ? configured : DEFAULT_GEMINI_MODEL;
}
