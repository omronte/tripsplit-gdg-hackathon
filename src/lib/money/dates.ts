import type { DateStr, LedgerMember } from "./types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateStr(value: string): value is DateStr {
  return DATE_RE.test(value);
}

function toUtcMs(date: DateStr): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole days from `a` to `b` (b - a). */
export function daysBetween(a: DateStr, b: DateStr): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / 86_400_000);
}

/** 1-based trip day number for a date ("Day 1" = start date). */
export function tripDayNumber(startDate: DateStr, date: DateStr): number {
  return daysBetween(startDate, date) + 1;
}

export function addDays(date: DateStr, days: number): DateStr {
  const d = new Date(toUtcMs(date) + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/** Every date from start to end inclusive. */
export function eachDay(start: DateStr, end: DateStr): DateStr[] {
  const out: DateStr[] = [];
  const n = daysBetween(start, end);
  for (let i = 0; i <= n; i++) out.push(addDays(start, i));
  return out;
}

/** Calendar date of an instant in a given IANA time zone. */
export function dateInZone(instant: Date, timeZone: string): DateStr {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

/**
 * Is the member sharing costs on this date?
 * Joiners pay from their join day (inclusive); leavers pay up to their last day (inclusive).
 */
export function isActiveOn(
  member: Pick<LedgerMember, "activeFrom" | "activeUntil">,
  date: DateStr,
) {
  if (date < member.activeFrom) return false;
  if (member.activeUntil !== null && date > member.activeUntil) return false;
  return true;
}
