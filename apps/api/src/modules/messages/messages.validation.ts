import { MessageError } from "./messages.errors";

export const MAX_MESSAGE_LENGTH = 2000;
const CLIENT_KEY = /^[A-Za-z0-9-]{8,36}$/;

export function readMessageText(value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > MAX_MESSAGE_LENGTH)
    throw new MessageError(
      400,
      "VALIDATION_ERROR",
      `A message has 1 to ${MAX_MESSAGE_LENGTH} characters.`,
    );
  return text;
}

export function readClientKey(value: unknown) {
  return typeof value === "string" && CLIENT_KEY.test(value) ? value : null;
}
