import { describe, expect, it } from "vitest";
import {
  activeOn,
  calculateAccounts,
  distributeEvenly,
  minimizePayments,
  tripGuide,
} from "./ledger";

describe("TripSplit ledger", () => {
  it("allocates every minor unit deterministically", () => {
    expect([...distributeEvenly(1000, ["c", "a", "b"])]).toEqual([
      ["a", 334],
      ["b", 333],
      ["c", 333],
    ]);
  });

  it("uses inclusive member dates", () => {
    const late = { id: "n", name: "Neha", activeFrom: "2026-12-11", activeUntil: "2026-12-12" };
    expect(activeOn(late, "2026-12-10")).toBe(false);
    expect(activeOn(late, "2026-12-11")).toBe(true);
    expect(activeOn(late, "2026-12-12")).toBe(true);
    expect(activeOn(late, "2026-12-13")).toBe(false);
  });

  it("keeps a late arrival out of costs from earlier dates", () => {
    const roster = [
      { id: "a", name: "A", activeFrom: "2026-12-10", activeUntil: null },
      { id: "n", name: "N", activeFrom: "2026-12-12", activeUntil: null },
    ];
    const accounts = calculateAccounts(roster, [
      {
        id: "c",
        title: "Dinner",
        amountMinor: 1001,
        spentOn: "2026-12-11",
        payerId: "a",
        participantIds: ["a"],
        category: "food",
      },
    ]);
    expect(accounts.find((line) => line.personId === "n")?.shareMinor).toBe(0);
    expect(accounts.find((line) => line.personId === "a")?.netMinor).toBe(0);
  });

  it("finds independent zero-sum groups to minimize payments", () => {
    const accounts = [
      { personId: "p1", name: "p1", paidMinor: 7, shareMinor: 0, netMinor: 7 },
      { personId: "p2", name: "p2", paidMinor: 5, shareMinor: 0, netMinor: 5 },
      { personId: "m1", name: "m1", paidMinor: 0, shareMinor: 5, netMinor: -5 },
      { personId: "m2", name: "m2", paidMinor: 0, shareMinor: 4, netMinor: -4 },
      { personId: "m3", name: "m3", paidMinor: 0, shareMinor: 3, netMinor: -3 },
    ];
    expect(minimizePayments(accounts)).toHaveLength(3);
  });

  it("gives contextual suggestions based on route, spend, and personal balance", () => {
    expect(
      tripGuide({
        date: "2026-12-12",
        startDate: "2026-12-10",
        endDate: "2026-12-12",
        stops: 2,
        expenses: 1,
        budgetMinor: 1000,
        totalMinor: 900,
        currentPersonId: "a",
        accounts: [{ personId: "a", name: "A", paidMinor: 0, shareMinor: 300, netMinor: -300 }],
      }),
    ).toEqual([
      "Add a stop or two so the group can map the full journey.",
      "You have used at least 80% of the trip budget. Check the latest costs before booking more.",
      "Your balance is 300 minor units to pay back.",
      "The trip is nearly complete. Review balances and plan the final settle-up.",
    ]);
  });
});
