import { describe, expect, it } from "vitest";
import {
  allocate,
  analyseTrip,
  computeLedger,
  computeShares,
  formatMoney,
  parseAmount,
  simplifyDebts,
  SplitError,
  type LedgerExpense,
  type LedgerMember,
  type Transfer,
} from "./index";

/* ---------- helpers ---------- */

const D = (day: number) => `2026-12-${String(11 + day).padStart(2, "0")}`; // Day 1 = 2026-12-12

function member(id: string, order: number, from = D(1), until: string | null = null): LedgerMember {
  return { id, name: id, activeFrom: from, activeUntil: until, order };
}

let seq = 0;
function expense(
  partial: Partial<LedgerExpense> & Pick<LedgerExpense, "amountMinor" | "paidById">,
): LedgerExpense {
  return {
    id: `e${++seq}`,
    title: "Expense",
    spentOn: D(1),
    category: "other",
    splitType: "equal",
    participantMode: "auto",
    splits: [],
    ...partial,
  };
}

function applyTransfers(nets: Map<string, number>, transfers: Transfer[]) {
  const out = new Map(nets);
  for (const t of transfers) {
    out.set(t.fromId, (out.get(t.fromId) ?? 0) + t.amountMinor);
    out.set(t.toId, (out.get(t.toId) ?? 0) - t.amountMinor);
  }
  return out;
}

const netsOf = (r: ReturnType<typeof computeLedger>) =>
  new Map([...r.balances.values()].map((b) => [b.memberId, b.net]));

/* ---------- allocate / rounding ---------- */

describe("allocate (rounding)", () => {
  it("splits ₹100 three ways so the total matches exactly", () => {
    const parts = allocate(10000, [1, 1, 1]);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((a, b) => a + b)).toBe(10000);
  });

  it("is deterministic and favours earlier people on ties", () => {
    expect(allocate(2, [1, 1, 1])).toEqual([1, 1, 0]);
    expect(allocate(2, [1, 1, 1])).toEqual(allocate(2, [1, 1, 1]));
  });

  it("handles weights and zero weights", () => {
    expect(allocate(1000, [2, 1, 1])).toEqual([500, 250, 250]);
    expect(allocate(1001, [1, 0, 1])).toEqual([501, 0, 500]);
  });

  it("always sums to the total for awkward amounts", () => {
    for (let total = 0; total < 2000; total += 7) {
      for (let n = 1; n <= 9; n++) {
        const parts = allocate(total, Array(n).fill(1));
        expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
        expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
      }
    }
  });
});

/* ---------- split rules ---------- */

describe("computeShares", () => {
  const A = member("A", 0);
  const B = member("B", 1);
  const C = member("C", 2);
  const late = member("N", 3, D(4)); // joins Day 4
  const leaver = member("L", 4, D(1), D(3)); // last day Day 3

  it("person joins mid-trip → not charged for earlier expenses", () => {
    const r = computeShares(expense({ amountMinor: 240000, paidById: "B", spentOn: D(2) }), [
      A,
      B,
      C,
      late,
    ]);
    expect(r.participants).toEqual(["A", "B", "C"]);
    expect(r.shares.has("N")).toBe(false);
    expect(r.excluded).toEqual([{ memberId: "N", reason: "not_joined_yet" }]);
  });

  it("late joiner IS charged from their join day onwards", () => {
    const r = computeShares(expense({ amountMinor: 120000, paidById: "C", spentOn: D(4) }), [
      A,
      B,
      C,
      late,
    ]);
    expect(r.shares.get("N")).toBe(30000);
  });

  it("admin can explicitly include a late joiner in an earlier expense", () => {
    const r = computeShares(
      expense({
        amountMinor: 1000,
        paidById: "A",
        spentOn: D(1),
        participantMode: "custom",
        splits: ["A", "N"].map((memberId) => ({ memberId, value: null })),
      }),
      [A, late],
    );
    expect(r.shares.get("N")).toBe(500);
  });

  it("person leaves early → not charged after their exit, but charged on their last day", () => {
    const onLastDay = computeShares(expense({ amountMinor: 900, paidById: "A", spentOn: D(3) }), [
      A,
      B,
      leaver,
    ]);
    expect(onLastDay.shares.get("L")).toBe(300);
    const after = computeShares(expense({ amountMinor: 900, paidById: "A", spentOn: D(4) }), [
      A,
      B,
      leaver,
    ]);
    expect(after.shares.has("L")).toBe(false);
    expect(after.excluded).toEqual([{ memberId: "L", reason: "already_left" }]);
  });

  it("split among only some people → only they are affected", () => {
    const r = computeShares(
      expense({
        amountMinor: 1000,
        paidById: "A",
        participantMode: "custom",
        splits: [
          { memberId: "B", value: null },
          { memberId: "C", value: null },
        ],
      }),
      [A, B, C],
    );
    expect([...r.shares.keys()]).toEqual(["B", "C"]);
  });

  it("exact amounts must add up to the total", () => {
    const ok = computeShares(
      expense({
        amountMinor: 1000,
        paidById: "A",
        splitType: "exact",
        participantMode: "custom",
        splits: [
          { memberId: "A", value: 700 },
          { memberId: "B", value: 300 },
        ],
      }),
      [A, B],
    );
    expect(ok.shares.get("A")).toBe(700);
    expect(() =>
      computeShares(
        expense({
          amountMinor: 1000,
          paidById: "A",
          splitType: "exact",
          participantMode: "custom",
          splits: [
            { memberId: "A", value: 700 },
            { memberId: "B", value: 200 },
          ],
        }),
        [A, B],
      ),
    ).toThrow(SplitError);
  });

  it("supports shares and percentages with exact totals", () => {
    const shares = computeShares(
      expense({
        amountMinor: 1001,
        paidById: "A",
        splitType: "shares",
        participantMode: "custom",
        splits: [
          { memberId: "A", value: 2 },
          { memberId: "B", value: 1 },
        ],
      }),
      [A, B],
    );
    expect(shares.shares.get("A")! + shares.shares.get("B")!).toBe(1001);
    const pct = computeShares(
      expense({
        amountMinor: 999,
        paidById: "A",
        splitType: "percent",
        participantMode: "custom",
        splits: [
          { memberId: "A", value: 3333 },
          { memberId: "B", value: 3333 },
          { memberId: "C", value: 3334 },
        ],
      }),
      [A, B, C],
    );
    expect([...pct.shares.values()].reduce((a, b) => a + b)).toBe(999);
  });

  it("if nobody was on the trip that day, the payer carries it", () => {
    const r = computeShares(expense({ amountMinor: 500, paidById: "N", spentOn: D(1) }), [late]);
    expect(r.payerFallback).toBe(true);
    expect(r.shares.get("N")).toBe(500);
  });
});

/* ---------- balances ---------- */

describe("computeLedger", () => {
  it("payer who is part of the split is not owed their own share", () => {
    const r = computeLedger({
      members: [member("A", 0), member("B", 1)],
      expenses: [expense({ amountMinor: 1000, paidById: "A" })],
      settlements: [],
    });
    expect(r.balances.get("A")!.net).toBe(500);
    expect(r.balances.get("B")!.net).toBe(-500);
    expect(r.directDebts.has("A→A")).toBe(false);
  });

  it("recorded payments reduce what people owe", () => {
    const r = computeLedger({
      members: [member("A", 0), member("B", 1)],
      expenses: [expense({ amountMinor: 1000, paidById: "A" })],
      settlements: [{ fromId: "B", toId: "A", amountMinor: 500, paidOn: D(2) }],
    });
    expect(r.balances.get("A")!.net).toBe(0);
    expect(r.balances.get("B")!.net).toBe(0);
  });

  it("asOf shows the running balance at a point in the trip", () => {
    const ledger = {
      members: [member("A", 0), member("B", 1)],
      expenses: [
        expense({ amountMinor: 1000, paidById: "A", spentOn: D(1) }),
        expense({ amountMinor: 3000, paidById: "B", spentOn: D(3) }),
      ],
      settlements: [],
    };
    expect(computeLedger(ledger, D(2)).balances.get("A")!.net).toBe(500);
    expect(computeLedger(ledger).balances.get("A")!.net).toBe(-1000);
  });
});

/* ---------- settlement ---------- */

describe("simplifyDebts", () => {
  it("circular debts (A→B→C→A) cancel to zero payments", () => {
    const r = computeLedger({
      members: [member("A", 0), member("B", 1), member("C", 2)],
      expenses: [
        // A covers B, B covers C, C covers A — same amount each.
        expense({
          amountMinor: 100,
          paidById: "A",
          participantMode: "custom",
          splits: [{ memberId: "B", value: null }],
        }),
        expense({
          amountMinor: 100,
          paidById: "B",
          participantMode: "custom",
          splits: [{ memberId: "C", value: null }],
        }),
        expense({
          amountMinor: 100,
          paidById: "C",
          participantMode: "custom",
          splits: [{ memberId: "A", value: null }],
        }),
      ],
      settlements: [],
    });
    const nets = [...r.balances.values()].map((b) => ({ id: b.memberId, net: b.net }));
    expect(simplifyDebts(nets)).toEqual([]);
  });

  it("partial circular debts are simplified", () => {
    const nets = [
      { id: "A", net: 50 },
      { id: "B", net: 0 },
      { id: "C", net: -50 },
    ];
    expect(simplifyDebts(nets)).toEqual([{ fromId: "C", toId: "A", amountMinor: 50 }]);
  });

  it("finds the true minimum where greedy would use an extra payment", () => {
    // Two independent groups: {+5, −5} and {+7, −4, −3}. Optimal = 1 + 2 = 3.
    // Plain greedy (largest creditor ↔ largest debtor) needs 4.
    const nets = [
      { id: "p7", net: 7 },
      { id: "p5", net: 5 },
      { id: "m5", net: -5 },
      { id: "m4", net: -4 },
      { id: "m3", net: -3 },
    ];
    const t = simplifyDebts(nets);
    expect(t).toHaveLength(3);
    const settled = applyTransfers(new Map(nets.map((n) => [n.id, n.net])), t);
    for (const v of settled.values()) expect(v).toBe(0);
  });

  it("rejects balances that do not sum to zero", () => {
    expect(() => simplifyDebts([{ id: "A", net: 1 }])).toThrow();
  });

  it("random ledgers: shares add up, balances sum to zero, settlement clears everyone in ≤ n−1 payments", () => {
    let seed = 42;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let round = 0; round < 200; round++) {
      const n = 2 + Math.floor(rand() * 9);
      const members = Array.from({ length: n }, (_, i) => {
        const from = D(1 + Math.floor(rand() * 3));
        const until = rand() < 0.2 ? D(4 + Math.floor(rand() * 3)) : null;
        return member(`m${i}`, i, from, until);
      });
      const expenses: LedgerExpense[] = Array.from({ length: 1 + Math.floor(rand() * 15) }, () =>
        expense({
          amountMinor: 1 + Math.floor(rand() * 500000),
          paidById: members[Math.floor(rand() * n)].id,
          spentOn: D(1 + Math.floor(rand() * 6)),
        }),
      );
      const r = computeLedger({ members, expenses, settlements: [] });
      for (const e of expenses) {
        const sum = [...r.shares.get(e.id)!.shares.values()].reduce((a, b) => a + b, 0);
        expect(sum).toBe(e.amountMinor);
      }
      const nets = netsOf(r);
      expect([...nets.values()].reduce((a, b) => a + b, 0)).toBe(0);
      const transfers = simplifyDebts([...nets].map(([id, net]) => ({ id, net })));
      const nonZero = [...nets.values()].filter((v) => v !== 0).length;
      expect(transfers.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
      for (const t of transfers) expect(t.amountMinor).toBeGreaterThan(0);
      for (const v of applyTransfers(nets, transfers).values()) expect(v).toBe(0);
    }
  });
});

/* ---------- the PDF's sample scenario ---------- */

describe("Rajasthan Trip (problem statement §9)", () => {
  // Aman, Riya, Karan from Day 1; Neha joins on Day 4.
  const members = [
    member("aman", 0),
    member("riya", 1),
    member("karan", 2),
    member("neha", 3, D(4)),
  ];
  const expenses: LedgerExpense[] = [
    expense({
      title: "Jaipur hotel",
      amountMinor: 900000,
      paidById: "aman",
      spentOn: D(1),
      category: "stay",
    }),
    expense({
      title: "Dinner in Jaipur",
      amountMinor: 240000,
      paidById: "riya",
      spentOn: D(2),
      category: "food",
    }),
    expense({
      title: "Scooter rental",
      amountMinor: 120000,
      paidById: "karan",
      spentOn: D(4),
      category: "transport",
    }),
  ];
  const ledger = { members, expenses, settlements: [] };

  it("Neha is not charged for the Day 2 dinner or the Jaipur hotel", () => {
    const r = computeLedger(ledger);
    expect(r.shares.get(expenses[0].id)!.shares.has("neha")).toBe(false);
    expect(r.shares.get(expenses[1].id)!.shares.has("neha")).toBe(false);
    expect(r.shares.get(expenses[2].id)!.shares.get("neha")).toBe(30000);
  });

  it("produces the right balances and a minimal settlement", () => {
    const a = analyseTrip(ledger, { startDate: D(1), endDate: D(6) });
    const net = Object.fromEntries(a.perPerson.map((p) => [p.memberId, p.net]));
    expect(net).toEqual({ aman: 490000, riya: -170000, karan: -290000, neha: -30000 });
    expect(a.total).toBe(1260000);
    expect(a.transfers).toHaveLength(3);
    expect(a.transfers.every((t) => t.toId === "aman")).toBe(true);
    expect(a.byCategory.find((c) => c.category === "stay")!.amount).toBe(900000);
    expect(a.byDay).toHaveLength(6);
    expect(a.byDay[3].amount).toBe(120000);
  });
});

/* ---------- formatting ---------- */

describe("money formatting", () => {
  it("parses typed amounts into minor units without float error", () => {
    expect(parseAmount("1,200.50", "INR")).toBe(120050);
    expect(parseAmount("0.1", "INR")).toBe(10);
    expect(parseAmount("19.99", "USD")).toBe(1999);
    expect(parseAmount("1.234", "INR")).toBeNull();
    expect(parseAmount("abc", "INR")).toBeNull();
    expect(parseAmount("500", "JPY")).toBe(500);
  });

  it("formats rupees Indian-style", () => {
    expect(formatMoney(1260000, "INR")).toBe("₹12,600");
    expect(formatMoney(12345678900, "INR")).toBe("₹12,34,56,789");
    expect(formatMoney(-170000, "INR")).toBe("−₹1,700");
    expect(formatMoney(333, "INR")).toBe("₹3.33");
  });
});
