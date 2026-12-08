import { allocate } from "./allocate";
import { isActiveOn } from "./dates";
import type { LedgerExpense, LedgerMember, ShareResult } from "./types";

export class SplitError extends Error {
  constructor(
    message: string,
    readonly code:
      | "no_participants"
      | "exact_mismatch"
      | "percent_mismatch"
      | "invalid_value"
      | "unknown_member",
  ) {
    super(message);
    this.name = "SplitError";
  }
}

function byOrder(members: Map<string, LedgerMember>) {
  return (a: string, b: string) => {
    const ma = members.get(a);
    const mb = members.get(b);
    const oa = ma?.order ?? Number.MAX_SAFE_INTEGER;
    const ob = mb?.order ?? Number.MAX_SAFE_INTEGER;
    return oa === ob ? a.localeCompare(b) : oa - ob;
  };
}

/**
 * Work out who shares an expense and how much each person owes.
 *
 * - participantMode "auto": everyone active on the expense date. People who
 *   had not joined yet, or had already left, are excluded (and reported).
 * - participantMode "custom": exactly the listed people (the admin may
 *   explicitly include someone outside their active dates).
 *
 * The returned shares always add up exactly to the expense amount.
 */
export function computeShares(expense: LedgerExpense, allMembers: LedgerMember[]): ShareResult {
  const members = new Map(allMembers.map((m) => [m.id, m]));
  const order = byOrder(members);
  const excluded: ShareResult["excluded"] = [];

  let participants: string[];
  if (expense.participantMode === "auto") {
    participants = [];
    for (const m of allMembers) {
      if (isActiveOn(m, expense.spentOn)) participants.push(m.id);
      else
        excluded.push({
          memberId: m.id,
          reason: expense.spentOn < m.activeFrom ? "not_joined_yet" : "already_left",
        });
    }
  } else {
    participants = [...new Set(expense.splits.map((s) => s.memberId))];
    for (const id of participants) {
      if (!members.has(id)) throw new SplitError(`Unknown member ${id}`, "unknown_member");
    }
  }
  participants.sort(order);

  let payerFallback = false;
  if (participants.length === 0) {
    if (expense.participantMode === "custom") {
      throw new SplitError("Pick at least one person to split with", "no_participants");
    }
    // Nobody was on the trip that day: the payer carries it alone.
    participants = [expense.paidById];
    payerFallback = true;
  }

  const valueOf = new Map(expense.splits.map((s) => [s.memberId, s.value]));
  const shares = new Map<string, number>();
  const amount = expense.amountMinor;

  // Auto-mode with a fallback or an equal split: weights of 1.
  const splitType = payerFallback ? "equal" : expense.splitType;

  switch (splitType) {
    case "equal": {
      const parts = allocate(
        amount,
        participants.map(() => 1),
      );
      participants.forEach((id, i) => shares.set(id, parts[i]));
      break;
    }
    case "exact": {
      let sum = 0;
      for (const id of participants) {
        const v = valueOf.get(id);
        if (v == null || !Number.isSafeInteger(v) || v < 0) {
          throw new SplitError("Every person needs an amount", "invalid_value");
        }
        shares.set(id, v);
        sum += v;
      }
      if (sum !== amount) {
        throw new SplitError(
          `Exact amounts add up to ${sum}, but the expense is ${amount}`,
          "exact_mismatch",
        );
      }
      break;
    }
    case "shares": {
      const weights = participants.map((id) => {
        const v = valueOf.get(id) ?? 1;
        if (!Number.isFinite(v) || v < 0)
          throw new SplitError("Shares must be positive", "invalid_value");
        return v;
      });
      if (weights.every((w) => w === 0)) {
        throw new SplitError("At least one person needs a share", "invalid_value");
      }
      const parts = allocate(amount, weights);
      participants.forEach((id, i) => shares.set(id, parts[i]));
      break;
    }
    case "percent": {
      const bps = participants.map((id) => {
        const v = valueOf.get(id);
        if (v == null || !Number.isSafeInteger(v) || v < 0) {
          throw new SplitError("Every person needs a percentage", "invalid_value");
        }
        return v;
      });
      const total = bps.reduce((a, b) => a + b, 0);
      if (total !== 10_000) {
        throw new SplitError(`Percentages add up to ${total / 100}%, not 100%`, "percent_mismatch");
      }
      const parts = allocate(amount, bps);
      participants.forEach((id, i) => shares.set(id, parts[i]));
      break;
    }
  }

  return { shares, participants, excluded, payerFallback };
}
