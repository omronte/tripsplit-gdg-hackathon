import { describe, expect, it } from "vitest";
import { estimateLeg, haversineKm, suggestMode } from "./geo";

const origin = { lat: 0, lng: 0 };
const oneDegreeEast = { lat: 0, lng: 1 };

describe("haversineKm", () => {
  it("measures great-circle distance", () => {
    expect(haversineKm(origin, oneDegreeEast)).toBeCloseTo(111.19, 1);
    expect(haversineKm(origin, origin)).toBe(0);
    // Delhi → Jaipur, about 235 km in a straight line.
    expect(haversineKm({ lat: 28.6139, lng: 77.209 }, { lat: 26.9124, lng: 75.7873 })).toBeCloseTo(
      235,
      -1,
    );
  });
});

describe("estimateLeg", () => {
  it("adds a detour and overhead per mode, rounding the time", () => {
    expect(estimateLeg(origin, oneDegreeEast, "car")).toEqual({ km: 145, minutes: 165 });
    expect(estimateLeg(origin, oneDegreeEast, "flight")).toEqual({ km: 117, minutes: 165 });
    expect(estimateLeg(origin, oneDegreeEast, "walk")).toEqual({ km: 139, minutes: 1860 });
  });

  it("gives distance but no time when the mode isn't set", () => {
    expect(estimateLeg(origin, oneDegreeEast, null)).toEqual({ km: 145, minutes: null });
  });

  it("never estimates less than 5 minutes", () => {
    expect(estimateLeg(origin, { lat: 0, lng: 0.01 }, "car")?.minutes).toBe(5);
  });

  it("needs coordinates on both stops", () => {
    expect(estimateLeg({ lat: null, lng: null }, oneDegreeEast, "car")).toBeNull();
  });
});

describe("suggestMode", () => {
  it("suggests a sensible mode for the distance", () => {
    expect([2, 3, 59, 60, 599, 600].map(suggestMode)).toEqual([
      "walk",
      "car",
      "car",
      "train",
      "train",
      "flight",
    ]);
  });
});
