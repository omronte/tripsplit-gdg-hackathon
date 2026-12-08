import { describe, expect, it } from "vitest";
import { normaliseJoinCode, newJoinCode } from "./ids";
import { expenseSchema, settlementSchema, stopFieldsSchema, tripCreateSchema } from "./validation";

const trip = {
  name: "  Rajasthan Trip ",
  origin: "Delhi",
  destination: "Udaipur",
  startDate: "2026-12-03",
  endDate: "2026-12-08",
  currency: "INR",
};

const expense = {
  tripId: "t1",
  title: "Dinner",
  amountMinor: 120_000,
  category: "food",
  spentOn: "2026-12-04",
  paidById: "m1",
  splitType: "equal",
  participantMode: "auto",
  splits: [],
};

describe("tripCreateSchema", () => {
  it("trims text and accepts a valid trip", () => {
    expect(tripCreateSchema.parse(trip).name).toBe("Rajasthan Trip");
  });

  it("rejects an end date before the start", () => {
    const r = tripCreateSchema.safeParse({ ...trip, endDate: "2026-12-01" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({
      path: ["endDate"],
      message: "End date can't be before the start",
    });
  });

  it("rejects malformed dates and blank names", () => {
    expect(tripCreateSchema.safeParse({ ...trip, startDate: "3/12/2026" }).success).toBe(false);
    expect(tripCreateSchema.safeParse({ ...trip, name: "   " }).success).toBe(false);
  });
});

describe("expenseSchema", () => {
  it("defaults isPlanned and turns blank notes into null", () => {
    const v = expenseSchema.parse({ ...expense, notes: "  " });
    expect(v.isPlanned).toBe(false);
    expect(v.notes).toBeNull();
  });

  it("requires a positive whole amount in minor units", () => {
    expect(expenseSchema.safeParse({ ...expense, amountMinor: 0 }).error?.issues[0].message).toBe(
      "Enter an amount",
    );
    expect(expenseSchema.safeParse({ ...expense, amountMinor: 10.5 }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...expense, amountMinor: -100 }).success).toBe(false);
  });

  it("rejects unknown categories and split types", () => {
    expect(expenseSchema.safeParse({ ...expense, category: "bribes" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...expense, splitType: "vibes" }).success).toBe(false);
  });

  it("caps text lengths", () => {
    expect(expenseSchema.safeParse({ ...expense, title: "x".repeat(81) }).success).toBe(false);
  });
});

describe("stopFieldsSchema", () => {
  it("accepts times with or without an offset and blanks as null", () => {
    expect(
      stopFieldsSchema.parse({ name: "Jaipur", arriveAt: "2026-12-03T10:45:00+05:30" }).arriveAt,
    ).toBe("2026-12-03T10:45:00+05:30");
    expect(stopFieldsSchema.parse({ name: "Jaipur", arriveAt: "" }).arriveAt).toBeNull();
    expect(stopFieldsSchema.safeParse({ name: "Jaipur", arriveAt: "tomorrow" }).success).toBe(
      false,
    );
  });

  it("keeps coordinates on the globe", () => {
    expect(stopFieldsSchema.safeParse({ name: "X", lat: 91, lng: 0 }).success).toBe(false);
    expect(stopFieldsSchema.safeParse({ name: "X", lat: 0, lng: -181 }).success).toBe(false);
  });
});

describe("settlementSchema", () => {
  it("only records positive payments", () => {
    const base = { tripId: "t", fromId: "a", toId: "b", paidOn: "2026-12-08" };
    expect(settlementSchema.safeParse({ ...base, amountMinor: 500 }).success).toBe(true);
    expect(settlementSchema.safeParse({ ...base, amountMinor: 0 }).success).toBe(false);
  });
});

describe("join codes", () => {
  it("are 6 characters without look-alikes (0/O, 1/I/L)", () => {
    for (let i = 0; i < 200; i++)
      expect(newJoinCode()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/);
  });

  it("normalise what people type", () => {
    expect(normaliseJoinCode(" ab-12 cd ")).toBe("AB12CD");
  });
});
