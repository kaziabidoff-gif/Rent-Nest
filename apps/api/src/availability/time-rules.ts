type AvailabilityRule = { dayOfWeek: number; startTime: Date; endTime: Date };

function localParts(date: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).reduce<Record<string, string>>((result, part) => { result[part.type] = part.value; return result; }, {});
}

export function localDateKey(date: Date) {
  const parts = localParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function localDateDifference(startAt: Date, endAt: Date) {
  const [startYear, startMonth, startDay] = localDateKey(startAt).split("-").map(Number);
  const [endYear, endMonth, endDay] = localDateKey(endAt).split("-").map(Number);
  return (Date.UTC(endYear, endMonth - 1, endDay) - Date.UTC(startYear, startMonth - 1, startDay)) / 86_400_000;
}

export function localMinutesAfterMidnight(date: Date) {
  const parts = localParts(date);
  return Number(parts.hour) * 60 + Number(parts.minute);
}

export function isWithinAvailabilityRules(startAt: Date, endAt: Date, rules: AvailabilityRule[]) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  let cursor = new Date(startAt);
  while (cursor < endAt) {
    const parts = localParts(cursor);
    const weekday = days.indexOf(parts.weekday);
    const dayStartUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) - 6 * 60 * 60 * 1000;
    const nextDayUtc = dayStartUtc + 86_400_000;
    const segmentEnd = new Date(Math.min(endAt.getTime(), nextDayUtc));
    const startMinutes = Number(parts.hour) * 60 + Number(parts.minute);
    const endParts = localParts(segmentEnd);
    const endMinutes = segmentEnd.getTime() === nextDayUtc ? 1440 : Number(endParts.hour) * 60 + Number(endParts.minute);
    const dayRules = rules.filter((rule) => rule.dayOfWeek === weekday);
    if (!dayRules.some((rule) => {
      const from = rule.startTime.getUTCHours() * 60 + rule.startTime.getUTCMinutes();
      const to = rule.endTime.getUTCHours() * 60 + rule.endTime.getUTCMinutes();
      return startMinutes >= from && endMinutes <= to;
    })) return false;
    cursor = segmentEnd;
  }
  return true;
}
