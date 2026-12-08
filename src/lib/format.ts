import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { daysBetween } from "./money/dates";

const dayFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const shortFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const longFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const utcNoon = (date: string) => new Date(`${date}T12:00:00Z`);

/** "Thu, 15 Dec" */
export const formatDay = (date: string) => dayFmt.format(utcNoon(date));
/** "15 Dec" */
export const formatShortDate = (date: string) => shortFmt.format(utcNoon(date));
/** "15 Dec 2026" */
export const formatLongDate = (date: string) => longFmt.format(utcNoon(date));

/** "12–17 Dec" or "28 Dec – 2 Jan" */
export function formatDateRange(start: string, end: string) {
  const s = utcNoon(start);
  const e = utcNoon(end);
  if (start === end) return shortFmt.format(s);
  if (s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear()) {
    return `${s.getUTCDate()}–${shortFmt.format(e)}`;
  }
  return `${shortFmt.format(s)} – ${shortFmt.format(e)}`;
}

/** 1-based day number in the trip ("Day 3"); can be ≤ 0 or > dayCount outside the dates. */
export function dayNumber(tripStart: string, date: string) {
  return daysBetween(tripStart, date) + 1;
}

export function dayLabel(tripStart: string, date: string) {
  const n = dayNumber(tripStart, date);
  if (n >= 1) return `Day ${n}`;
  return n === 0 ? "Day before" : `${-n + 1} days before`;
}

/** ISO instant → value for <input type="datetime-local"> in the trip's zone. */
export function toZonedInput(iso: string | null, timeZone: string) {
  if (!iso) return "";
  return format(new TZDate(iso, timeZone), "yyyy-MM-dd'T'HH:mm");
}

/** <input type="datetime-local"> value in the trip's zone → ISO instant. */
export function fromZonedInput(value: string, timeZone: string): string | null {
  if (!value) return null;
  const [date, time = "00:00"] = value.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new TZDate(y, m - 1, d, h, min, timeZone).toISOString();
}

/** "Thu 15 Dec, 09:30" in the trip's zone. */
export function formatInstant(iso: string, timeZone: string) {
  return format(new TZDate(iso, timeZone), "EEE d MMM, HH:mm");
}

export function formatTime(iso: string, timeZone: string) {
  return format(new TZDate(iso, timeZone), "HH:mm");
}

/** 135 → "2h 15m" */
export function formatDuration(minutes: number | null | undefined) {
  if (minutes == null) return "";
  if (minutes < 60) return `${minutes}m`;
  const days = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  if (days > 0) return h ? `${days}d ${h}h` : `${days}d`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return `${d}d ago`;
}

export function pluralise(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
