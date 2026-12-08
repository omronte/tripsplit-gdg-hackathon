"use client";

import { formatDay } from "@/lib/format";
import { eachDay } from "@/lib/money";
import { useTrip } from "./trip-provider";

/** Native select of trip days ("Day 3 · Mon, 14 Dec"); keeps an out-of-range value selectable. */
export function DaySelect({
  id,
  value,
  onChange,
  disabled,
  emptyLabel,
  min,
}: {
  id: string;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
  /** When set, adds an option for "no day" (null) with this label. */
  emptyLabel?: string;
  /** Hide days before this one. */
  min?: string;
}) {
  const { trip, day } = useTrip();
  const days = eachDay(trip.startDate, trip.endDate).filter((d) => !min || d >= min);
  if (value && !days.includes(value)) days.push(value);
  days.sort();
  return (
    <select
      id={id}
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value || null)}
      className="h-11 w-full rounded-xl border-2 border-ink bg-paper px-3 text-base font-semibold outline-none focus-visible:shadow-pop-sm disabled:opacity-60 sm:text-sm"
    >
      {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
      {days.map((d) => (
        <option key={d} value={d}>
          {day(d)} · {formatDay(d)}
        </option>
      ))}
    </select>
  );
}
