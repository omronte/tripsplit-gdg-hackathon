import { describe, expect, it } from "vitest";
import { convertMinor, formatRate, parseRate } from "./index";

describe("parseRate", () => {
  it("parses decimals exactly", () => {
    expect(parseRate("92.73")).toEqual({ num: 9273n, den: 100n });
    expect(parseRate("1")).toEqual({ num: 1n, den: 1n });
    expect(parseRate(" 0.0108 ")).toEqual({ num: 108n, den: 10000n });
  });

  it("rejects zero, negatives and junk", () => {
    for (const bad of ["0", "0.000", "-1", "", "abc", "1.2.3", "1e3", ".5", "5."]) {
      expect(parseRate(bad), bad).toBeNull();
    }
  });
});

describe("convertMinor", () => {
  it("converts USD cents to INR paise", () => {
    // $40.00 at 92.73 = ₹3,709.20
    expect(convertMinor(4000, "USD", "INR", "92.73")).toBe(370920);
  });

  it("handles zero-decimal currencies on either side", () => {
    // ¥1,500 at 0.5612 INR/JPY = ₹841.80
    expect(convertMinor(1500, "JPY", "INR", "0.5612")).toBe(84180);
    // ₹1,000.00 at 1.78 JPY/INR = ¥1,780
    expect(convertMinor(100000, "INR", "JPY", "1.78")).toBe(1780);
  });

  it("rounds half up to the nearest minor unit, without float error", () => {
    // €0.01 at 0.5 → 0.005 → rounds up to ₹0.01
    expect(convertMinor(1, "EUR", "INR", "0.5")).toBe(1);
    // A float-hostile case: 1.15 × 100 is 114.99999999999999 in floating point.
    expect(convertMinor(100, "USD", "INR", "1.15")).toBe(115);
    // 0.1 + 0.2 style: $0.30 at 3 = ₹0.90 exactly.
    expect(convertMinor(30, "USD", "INR", "3")).toBe(90);
  });

  it("is deterministic for the same inputs", () => {
    const a = convertMinor(123457, "THB", "INR", "2.6189");
    const b = convertMinor(123457, "THB", "INR", "2.6189");
    expect(a).toBe(b);
    expect(a).toBe(323322); // 1,234.57 × 2.6189 = 3,233.215473 → ₹3,233.22
  });

  it("returns null for bad input", () => {
    expect(convertMinor(0, "USD", "INR", "92")).toBeNull();
    expect(convertMinor(-5, "USD", "INR", "92")).toBeNull();
    expect(convertMinor(100, "USD", "INR", "abc")).toBeNull();
  });
});

describe("formatRate", () => {
  it("keeps sensible precision", () => {
    expect(formatRate(92.7312)).toBe("92.7312");
    expect(formatRate(1234.5678)).toBe("1234.57");
    expect(formatRate(0.010812345)).toBe("0.010812");
    expect(formatRate(0)).toBe("");
  });
});
