import { describe, expect, it } from "vitest";
import { leavesSoon, MAX_TIPS, tripAssistant, tripPhase, type AssistantInput } from "./assistant";

const money = (minor: number) => `₹${(minor / 100).toFixed(2)}`;

/** The §9 Rajasthan trip on Day 5: Neha joined on Day 4, Karan leaves after Day 5. */
function base(overrides: Partial<AssistantInput> = {}): AssistantInput {
  return {
    today: "2026-12-07",
    startDate: "2026-12-03",
    endDate: "2026-12-08",
    closed: false,
    budgetMinor: null,
    totalSpend: 2_000_000,
    expenseCount: 12,
    me: { id: "aman", role: "admin" },
    members: [
      { id: "aman", name: "Aman", activeFrom: "2026-12-03", activeUntil: null },
      { id: "riya", name: "Riya", activeFrom: "2026-12-03", activeUntil: null },
      { id: "karan", name: "Karan", activeFrom: "2026-12-03", activeUntil: "2026-12-07" },
      { id: "neha", name: "Neha", activeFrom: "2026-12-06", activeUntil: null },
    ],
    stops: [
      { name: "Delhi", modeFromPrev: null, arriveAt: "2026-12-03T00:30:00Z" },
      { name: "Jaipur", modeFromPrev: "train", arriveAt: "2026-12-03T05:15:00Z" },
    ],
    net: { aman: 0, riya: 0, karan: 0, neha: 0 },
    transfers: [],
    ...overrides,
  };
}

const ids = (input: AssistantInput) => tripAssistant(input, money).map((t) => t.id);

describe("tripPhase", () => {
  it("is before, during or after the trip dates", () => {
    expect(tripPhase({ today: "2026-12-01", startDate: "2026-12-03", endDate: "2026-12-08" })).toBe(
      "before",
    );
    expect(tripPhase({ today: "2026-12-03", startDate: "2026-12-03", endDate: "2026-12-08" })).toBe(
      "during",
    );
    expect(tripPhase({ today: "2026-12-08", startDate: "2026-12-03", endDate: "2026-12-08" })).toBe(
      "during",
    );
    expect(tripPhase({ today: "2026-12-09", startDate: "2026-12-03", endDate: "2026-12-08" })).toBe(
      "after",
    );
  });
});

describe("leavesSoon", () => {
  it("flags a last day of today or tomorrow only", () => {
    expect(leavesSoon({ activeUntil: "2026-12-07" }, "2026-12-07")).toBe("leaves after today");
    expect(leavesSoon({ activeUntil: "2026-12-08" }, "2026-12-07")).toBe("leaves after tomorrow");
    expect(leavesSoon({ activeUntil: "2026-12-09" }, "2026-12-07")).toBeNull();
    expect(leavesSoon({ activeUntil: "2026-12-06" }, "2026-12-07")).toBeNull();
    expect(leavesSoon({ activeUntil: null }, "2026-12-07")).toBeNull();
  });
});

describe("tripAssistant", () => {
  it("tells me who to pay, using the settle-up plan's amount", () => {
    const tips = tripAssistant(
      base({
        net: { aman: -50_000, riya: 50_000, karan: 0, neha: 0 },
        transfers: [{ fromId: "aman", toId: "riya", amountMinor: 50_000 }],
      }),
      money,
    );
    expect(tips[0]).toMatchObject({
      id: "pay-riya",
      tone: "act",
      title: "Pay Riya ₹500.00",
      action: { kind: "settle" },
    });
  });

  it("puts settling with someone who leaves today first", () => {
    const tips = tripAssistant(
      base({
        net: { aman: 30_000, riya: -10_000, karan: -20_000, neha: 0 },
        transfers: [
          { fromId: "riya", toId: "aman", amountMinor: 10_000 },
          { fromId: "karan", toId: "aman", amountMinor: 20_000 },
        ],
      }),
      money,
    );
    expect(tips[0]).toMatchObject({
      id: "collect-karan",
      tone: "warn",
      title: "Karan owes you ₹200.00",
    });
    expect(tips[0].body).toContain("leaves after today");
    expect(tips.find((t) => t.id === "collect-riya")?.tone).toBe("info");
  });

  it("warns the admin about a leaver whose debt is with someone else", () => {
    const tips = tripAssistant(
      base({
        net: { aman: 0, riya: 20_000, karan: -20_000, neha: 0 },
        transfers: [{ fromId: "karan", toId: "riya", amountMinor: 20_000 }],
      }),
      money,
    );
    expect(tips.find((t) => t.id === "leaving-karan")?.title).toBe(
      "Karan leaves after today and still owes ₹200.00",
    );
  });

  it("does not show the leaver warning to ordinary members", () => {
    const input = base({
      me: { id: "neha", role: "member" },
      net: { aman: 0, riya: 20_000, karan: -20_000, neha: 0 },
      transfers: [{ fromId: "karan", toId: "riya", amountMinor: 20_000 }],
    });
    expect(ids(input)).not.toContain("leaving-karan");
  });

  it("suggests the active person who owes most pays the next bill", () => {
    const input = base({ net: { aman: 60_000, riya: -10_000, karan: -20_000, neha: -30_000 } });
    expect(tripAssistant(input, money).find((t) => t.id === "next-payer")?.title).toBe(
      "Neha should pay for the next shared bill",
    );
  });

  it("skips people who haven't joined yet or have left when picking the next payer", () => {
    // Day 2: Neha hasn't joined yet, so Karan (owing more than Riya) is next.
    const input = base({
      today: "2026-12-04",
      net: { aman: 60_000, riya: -10_000, karan: -20_000, neha: -30_000 },
    });
    expect(tripAssistant(input, money).find((t) => t.id === "next-payer")?.title).toBe(
      "Karan should pay for the next shared bill",
    );
  });

  it("says when I am the next payer and offers to add the expense", () => {
    const tip = tripAssistant(
      base({ net: { aman: -60_000, riya: 60_000, karan: 0, neha: 0 } }),
      money,
    ).find((t) => t.id === "next-payer");
    expect(tip).toMatchObject({
      title: "You should pay for the next shared bill",
      action: { kind: "expense" },
    });
  });

  it("warns when spending runs ahead of the days elapsed", () => {
    // Day 5 of 6: 4 days elapsed (67%), 95% spent → 28 pts ahead.
    const tip = tripAssistant(base({ budgetMinor: 2_100_000, totalSpend: 2_000_000 }), money).find(
      (t) => t.id === "budget-pace",
    );
    expect(tip).toMatchObject({
      tone: "warn",
      title: "95% of the budget is gone with 2 days left",
    });
    expect(tip?.body).toBe("To finish on budget, keep to about ₹500.00 a day.");
  });

  it("gives the daily allowance when spending is on track", () => {
    const tip = tripAssistant(base({ budgetMinor: 6_000_000, totalSpend: 2_000_000 }), money).find(
      (t) => t.id === "budget-pace",
    );
    expect(tip).toMatchObject({ tone: "info", title: "₹20000.00 a day left in the budget" });
  });

  it("flags going over budget", () => {
    const tip = tripAssistant(base({ budgetMinor: 1_500_000, totalSpend: 2_000_000 }), money).find(
      (t) => t.id === "budget-over",
    );
    expect(tip?.title).toBe("₹5000.00 over budget");
  });

  it("asks the admin to close a trip whose dates are over", () => {
    const admin = tripAssistant(base({ today: "2026-12-10" }), money);
    expect(admin[0]).toMatchObject({ id: "close-trip", action: { kind: "close" } });
    const member = tripAssistant(
      base({ today: "2026-12-10", me: { id: "riya", role: "member" } }),
      money,
    );
    expect(member[0].id).toBe("close-trip");
    expect(member[0].action).toBeUndefined();
  });

  it("before the trip, reminds people to add advance bookings", () => {
    expect(
      tripAssistant(base({ today: "2026-11-30" }), money).find((t) => t.id === "before-start")
        ?.title,
    ).toBe("The trip starts in 3 days");
  });

  it("points at gaps in the route", () => {
    const noMode = base({
      stops: [...base().stops, { name: "Ajmer", modeFromPrev: null, arriveAt: null }],
    });
    expect(tripAssistant(noMode, money).find((t) => t.id === "route-mode")?.title).toBe(
      "How are you getting to Ajmer?",
    );
    const noTime = base({
      stops: [...base().stops, { name: "Ajmer", modeFromPrev: "car", arriveAt: null }],
    });
    expect(tripAssistant(noTime, money).find((t) => t.id === "route-time")?.title).toBe(
      "Ajmer has no arrival time",
    );
  });

  it("asks a lone organiser to invite the group", () => {
    const input = base({ members: [base().members[0]], net: { aman: 0 }, expenseCount: 0 });
    expect(ids(input)).toContain("invite");
  });

  it("on a closed trip, lists what is left to settle or says everyone is square", () => {
    const open = tripAssistant(
      base({ closed: true, transfers: [{ fromId: "riya", toId: "neha", amountMinor: 1 }] }),
      money,
    );
    expect(open.map((t) => t.id)).toEqual(["closed-settle"]);
    expect(tripAssistant(base({ closed: true }), money).map((t) => t.id)).toEqual([
      "closed-square",
    ]);
  });

  it("says all is well when nothing needs attention", () => {
    expect(ids(base())).toEqual(["all-square"]);
  });

  it("shows at most MAX_TIPS, highest priority first", () => {
    const tips = tripAssistant(
      base({
        budgetMinor: 1_000_000,
        stops: [...base().stops, { name: "Ajmer", modeFromPrev: null, arriveAt: null }],
        net: { aman: -40_000, riya: 20_000, karan: 20_000, neha: 0 },
        transfers: [
          { fromId: "aman", toId: "riya", amountMinor: 20_000 },
          { fromId: "aman", toId: "karan", amountMinor: 20_000 },
        ],
      }),
      money,
    );
    expect(tips).toHaveLength(MAX_TIPS);
    expect(tips.map((t) => t.priority)).toEqual(
      [...tips.map((t) => t.priority)].sort((a, b) => b - a),
    );
    expect(tips[0].id).toBe("pay-karan");
  });
});
