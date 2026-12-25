const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** IDs are PostgreSQL UUID columns; a malformed ID can never match, so callers answer 404/400 without a query. */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

const STRICT_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Also checks the version and variant digits, so fewer strings pass than with isUuid. */
export function isStrictUuid(value: string) {
  return STRICT_UUID_PATTERN.test(value);
}
