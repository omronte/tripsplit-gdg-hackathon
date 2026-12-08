import { CATEGORIES, type Category } from "../constants";
import { computeLedger, type Ledger } from "./balances";
import { eachDay } from "./dates";
import { pairwiseTransferCount, simplifyDebts } from "./settle";
import type { DateStr, MemberBalance, Transfer } from "./types";

export interface TripAnalysis {
  total: number;
  perPerson: (MemberBalance & { name: string })[];
  byCategory: { category: Category; amount: number }[];
  byDay: { date: DateStr; amount: number; byCategory: Record<Category, number> }[];
  /** Per-person consumption by category (for stacked bars). */
  personCategory: { memberId: string; byCategory: Record<Category, number> }[];
  transfers: Transfer[];
  /** Payments needed if everybody just paid back whoever covered them. */
  unsimplifiedCount: number;
  biggestExpense: { id: string; title: string; amount: number } | null;
}

function emptyCategories(): Record<Category, number> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
}

export function analyseTrip(
  ledger: Ledger,
  trip: { startDate: DateStr; endDate: DateStr },
): TripAnalysis {
  const { balances, shares, directDebts } = computeLedger(ledger);
  const names = new Map(ledger.members.map((m) => [m.id, m.name]));

  const byCategory = emptyCategories();
  const personCategory = new Map<string, Record<Category, number>>();
  for (const m of ledger.members) personCategory.set(m.id, emptyCategories());

  // Day buckets cover the planned dates plus any expense outside them.
  let first = trip.startDate;
  let last = trip.endDate;
  for (const e of ledger.expenses) {
    if (e.spentOn < first) first = e.spentOn;
    if (e.spentOn > last) last = e.spentOn;
  }
  const days = new Map(
    eachDay(first, last).map((d) => [d, { date: d, amount: 0, byCategory: emptyCategories() }]),
  );

  let total = 0;
  let biggest: TripAnalysis["biggestExpense"] = null;
  for (const e of ledger.expenses) {
    total += e.amountMinor;
    byCategory[e.category] += e.amountMinor;
    const day = days.get(e.spentOn)!;
    day.amount += e.amountMinor;
    day.byCategory[e.category] += e.amountMinor;
    if (!biggest || e.amountMinor > biggest.amount) {
      biggest = { id: e.id, title: e.title, amount: e.amountMinor };
    }
    for (const [memberId, share] of shares.get(e.id)!.shares) {
      personCategory.get(memberId)![e.category] += share;
    }
  }

  const nets = [...balances.values()].map((b) => ({ id: b.memberId, net: b.net }));

  return {
    total,
    perPerson: [...balances.values()].map((b) => ({ ...b, name: names.get(b.memberId) ?? "?" })),
    byCategory: CATEGORIES.map((category) => ({ category, amount: byCategory[category] })),
    byDay: [...days.values()],
    personCategory: [...personCategory.entries()].map(([memberId, byCategory]) => ({
      memberId,
      byCategory,
    })),
    transfers: simplifyDebts(nets),
    unsimplifiedCount: pairwiseTransferCount(directDebts),
    biggestExpense: biggest,
  };
}
