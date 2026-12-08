import { computeShares } from "./split";
import type {
  DateStr,
  LedgerExpense,
  LedgerMember,
  LedgerSettlement,
  MemberBalance,
  ShareResult,
} from "./types";

export interface Ledger {
  members: LedgerMember[];
  expenses: LedgerExpense[];
  settlements: LedgerSettlement[];
}

export interface LedgerResult {
  balances: Map<string, MemberBalance>;
  /** Computed split for every expense, keyed by expense id. */
  shares: Map<string, ShareResult>;
  /** "from→to" → amount owed directly (before netting), for the comparison stat. */
  directDebts: Map<string, number>;
}

/**
 * Compute everyone's balance from scratch. Pure and deterministic: same
 * ledger in, same numbers out. Pass `asOf` to see balances at a point in
 * the trip (only expenses and payments dated on or before it count).
 */
export function computeLedger(ledger: Ledger, asOf?: DateStr): LedgerResult {
  const balances = new Map<string, MemberBalance>();
  const ensure = (memberId: string) => {
    let b = balances.get(memberId);
    if (!b) {
      b = { memberId, paid: 0, share: 0, sent: 0, received: 0, net: 0 };
      balances.set(memberId, b);
    }
    return b;
  };
  for (const m of ledger.members) ensure(m.id);

  const shares = new Map<string, ShareResult>();
  const directDebts = new Map<string, number>();

  for (const expense of ledger.expenses) {
    if (asOf && expense.spentOn > asOf) continue;
    const result = computeShares(expense, ledger.members);
    shares.set(expense.id, result);
    ensure(expense.paidById).paid += expense.amountMinor;
    for (const [memberId, share] of result.shares) {
      ensure(memberId).share += share;
      // The payer's own share is never "owed to themselves".
      if (memberId !== expense.paidById && share !== 0) {
        const key = `${memberId}→${expense.paidById}`;
        directDebts.set(key, (directDebts.get(key) ?? 0) + share);
      }
    }
  }

  for (const s of ledger.settlements) {
    if (asOf && s.paidOn > asOf) continue;
    ensure(s.fromId).sent += s.amountMinor;
    ensure(s.toId).received += s.amountMinor;
  }

  for (const b of balances.values()) {
    b.net = b.paid - b.share + b.sent - b.received;
  }

  return { balances, shares, directDebts };
}
