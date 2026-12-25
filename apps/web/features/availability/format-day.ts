/** "12 Mar 2027" for a YYYY-MM-DD day; UTC so the day never shifts with the reader's time zone. */
export function formatDay(key: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${key}T00:00:00Z`),
  );
}
