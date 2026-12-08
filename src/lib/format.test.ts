import { describe, expect, it } from "vitest";
import {
  dayLabel,
  dayNumber,
  formatDateRange,
  formatDuration,
  formatTime,
  fromZonedInput,
  initials,
  pluralise,
  timeAgo,
  toZonedInput,
} from "./format";

describe("trip days", () => {
  it("numbers days from the start date", () => {
    expect(dayNumber("2026-12-03", "2026-12-03")).toBe(1);
    expect(dayNumber("2026-12-03", "2026-12-08")).toBe(6);
  });

  it("labels days before the trip", () => {
    expect(dayLabel("2026-12-03", "2026-12-05")).toBe("Day 3");
    expect(dayLabel("2026-12-03", "2026-12-02")).toBe("Day before");
    expect(dayLabel("2026-12-03", "2026-12-01")).toBe("2 days before");
  });

  it("formats date ranges compactly", () => {
    expect(formatDateRange("2026-12-03", "2026-12-08")).toBe("3–8 Dec");
    expect(formatDateRange("2026-12-28", "2027-01-02")).toBe("28 Dec – 2 Jan");
    expect(formatDateRange("2026-12-03", "2026-12-03")).toBe("3 Dec");
  });
});

describe("time zones", () => {
  it("round-trips a datetime-local value through the trip's zone", () => {
    const iso = fromZonedInput("2026-12-03T09:30", "Asia/Kolkata");
    // The same instant as 04:00 UTC, written with the trip's offset.
    expect(iso).toBe("2026-12-03T09:30:00.000+05:30");
    expect(Date.parse(iso!)).toBe(Date.parse("2026-12-03T04:00:00Z"));
    expect(toZonedInput(iso, "Asia/Kolkata")).toBe("2026-12-03T09:30");
    expect(formatTime(iso!, "Asia/Kolkata")).toBe("09:30");
  });

  it("treats empty values as no time", () => {
    expect(fromZonedInput("", "Asia/Kolkata")).toBeNull();
    expect(toZonedInput(null, "Asia/Kolkata")).toBe("");
  });
});

describe("small formatters", () => {
  it("formats durations", () => {
    expect(formatDuration(null)).toBe("");
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(135)).toBe("2h 15m");
    expect(formatDuration(1440)).toBe("1d");
    expect(formatDuration(1500)).toBe("1d 1h");
  });

  it("makes initials", () => {
    expect(initials("  aman verma ")).toBe("AV");
    expect(initials("riya")).toBe("R");
    expect(initials("Neha Kapoor Singh")).toBe("NS");
    expect(initials("   ")).toBe("?");
  });

  it("says how long ago", () => {
    const now = Date.parse("2026-12-08T12:00:00Z");
    const ago = (s: number) => timeAgo(new Date(now - s * 1000).toISOString(), now);
    expect(ago(30)).toBe("just now");
    expect(ago(90)).toBe("2m ago");
    expect(ago(3 * 3600)).toBe("3h ago");
    expect(ago(2 * 86400)).toBe("2d ago");
    expect(timeAgo(new Date(now + 60_000).toISOString(), now)).toBe("just now");
  });

  it("pluralises", () => {
    expect(pluralise(1, "stop")).toBe("1 stop");
    expect(pluralise(3, "stop")).toBe("3 stops");
    expect(pluralise(2, "person", "people")).toBe("2 people");
  });
});
