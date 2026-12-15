type WeeklyAvailabilityRule = { dayOfWeek: number; startTime: Date; endTime: Date };

function dhakaParts(date: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).reduce<Record<string, string>>((parts, item) => { parts[item.type] = item.value; return parts; }, {});
}

export function isWithinAvailabilityRules(startAt: Date, endAt: Date, rules: WeeklyAvailabilityRule[]) {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  let cursor = new Date(startAt);
  while (cursor < endAt) {
    const parts = dhakaParts(cursor);
    const weekday = days.indexOf(parts.weekday);
    const localMidnightUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) - 6 * 60 * 60 * 1000;
    const nextLocalMidnight = localMidnightUtc + 24 * 60 * 60 * 1000;
    const segmentEnd = new Date(Math.min(endAt.getTime(), nextLocalMidnight));
    const startMinutes = Number(parts.hour) * 60 + Number(parts.minute);
    const endParts = dhakaParts(segmentEnd);
    const endMinutes = segmentEnd.getTime() === nextLocalMidnight ? 24 * 60 : Number(endParts.hour) * 60 + Number(endParts.minute);
    const dayRules = rules.filter((rule) => rule.dayOfWeek === weekday);
    if (!dayRules.length || !dayRules.some((rule) => {
      const from = rule.startTime.getUTCHours() * 60 + rule.startTime.getUTCMinutes();
      const to = rule.endTime.getUTCHours() * 60 + rule.endTime.getUTCMinutes();
      return startMinutes >= from && endMinutes <= to;
    })) return false;
    cursor = segmentEnd;
  }
  return true;
}
