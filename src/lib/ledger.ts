export type RosterEntry = {
  id: string;
  name: string;
  activeFrom: string;
  activeUntil: string | null;
};

export type CostEntry = {
  id: string;
  title: string;
  amountMinor: number;
  spentOn: string;
  payerId: string;
  participantIds: string[];
  splitType?: "equal" | "exact";
  splitValues?: Record<string, number>;
  category: string;
};

export type AccountLine = {
  personId: string;
  name: string;
  paidMinor: number;
  shareMinor: number;
  netMinor: number;
};

export type Payment = { fromId: string; toId: string; amountMinor: number };

export function activeOn(person: RosterEntry, day: string): boolean {
  return person.activeFrom <= day && (!person.activeUntil || day <= person.activeUntil);
}

export function distributeEvenly(total: number, ids: string[]): Map<string, number> {
  if (!Number.isSafeInteger(total) || total < 0)
    throw new RangeError("Cost must be a positive integer.");
  const ordered = [...new Set(ids)].sort();
  if (!ordered.length) throw new RangeError("Choose at least one person to share the cost.");
  const base = Math.floor(total / ordered.length);
  let remainder = total - base * ordered.length;
  return new Map(ordered.map((id) => [id, base + (remainder-- > 0 ? 1 : 0)]));
}

export function calculateAccounts(roster: RosterEntry[], costs: CostEntry[]): AccountLine[] {
  const lines = new Map(
    roster.map((person) => [
      person.id,
      { personId: person.id, name: person.name, paidMinor: 0, shareMinor: 0, netMinor: 0 },
    ]),
  );
  for (const cost of costs) {
    const payer = lines.get(cost.payerId);
    if (!payer) throw new Error("A cost references a payer outside this journey.");
    payer.paidMinor += cost.amountMinor;
    const eligible = [...new Set(cost.participantIds)].filter((id) => lines.has(id));
    const shares =
      cost.splitType === "exact"
        ? new Map(eligible.map((id) => [id, cost.splitValues?.[id] ?? Number.NaN]))
        : distributeEvenly(cost.amountMinor, eligible);
    const assigned = [...shares.values()].reduce((sum, share) => sum + share, 0);
    if (
      [...shares.values()].some((share) => !Number.isSafeInteger(share) || share < 0) ||
      assigned !== cost.amountMinor
    ) {
      throw new Error("A saved cost has invalid split amounts.");
    }
    for (const [personId, share] of shares) lines.get(personId)!.shareMinor += share;
  }
  return [...lines.values()].map((line) => ({
    ...line,
    netMinor: line.paidMinor - line.shareMinor,
  }));
}

function transferWithin(group: AccountLine[]): Payment[] {
  const credits = group.filter((entry) => entry.netMinor > 0).map((entry) => ({ ...entry }));
  const debits = group
    .filter((entry) => entry.netMinor < 0)
    .map((entry) => ({ ...entry, netMinor: -entry.netMinor }));
  const result: Payment[] = [];
  while (credits.length && debits.length) {
    credits.sort((a, b) => b.netMinor - a.netMinor || a.personId.localeCompare(b.personId));
    debits.sort((a, b) => b.netMinor - a.netMinor || a.personId.localeCompare(b.personId));
    const creditor = credits[0];
    const debtor = debits[0];
    const amountMinor = Math.min(creditor.netMinor, debtor.netMinor);
    result.push({ fromId: debtor.personId, toId: creditor.personId, amountMinor });
    creditor.netMinor -= amountMinor;
    debtor.netMinor -= amountMinor;
    if (!creditor.netMinor) credits.shift();
    if (!debtor.netMinor) debits.shift();
  }
  return result;
}

export function minimizePayments(accounts: AccountLine[]): Payment[] {
  const active = accounts.filter((entry) => entry.netMinor !== 0);
  const total = active.reduce((sum, entry) => sum + entry.netMinor, 0);
  if (total !== 0) throw new Error("Journey accounts do not balance to zero.");
  if (active.length > 16) return transferWithin(active);

  const n = active.length;
  const sums = new Float64Array(1 << n);
  for (let mask = 1; mask < 1 << n; mask++) {
    const bit = 31 - Math.clz32(mask & -mask);
    sums[mask] = sums[mask & (mask - 1)] + active[bit].netMinor;
  }

  const memo = new Map<number, number[]>();
  const partition = (mask: number): number[] => {
    if (!mask) return [];
    const saved = memo.get(mask);
    if (saved) return saved;
    const first = mask & -mask;
    let best: number[] = [];
    for (let subset = mask; subset; subset = (subset - 1) & mask) {
      if (!(subset & first) || sums[subset] !== 0) continue;
      const candidate = [subset, ...partition(mask ^ subset)];
      if (candidate.length > best.length) best = candidate;
    }
    memo.set(mask, best);
    return best;
  };

  return partition((1 << n) - 1).flatMap((mask) =>
    transferWithin(active.filter((_, index) => mask & (1 << index))),
  );
}

export type GuideContext = {
  date: string;
  startDate: string;
  endDate: string;
  stops: number;
  expenses: number;
  budgetMinor: number | null;
  totalMinor: number;
  accounts: AccountLine[];
  currentPersonId: string;
};

export function tripGuide(context: GuideContext): string[] {
  const suggestions: string[] = [];
  const me = context.accounts.find((account) => account.personId === context.currentPersonId);
  const remainingDays = Math.ceil(
    (Date.parse(`${context.endDate}T00:00:00Z`) - Date.parse(`${context.date}T00:00:00Z`)) /
      86_400_000,
  );

  if (context.stops < 3)
    suggestions.push("Add a stop or two so the group can map the full journey.");
  if (context.expenses === 0)
    suggestions.push("Log the first shared cost to start everyone’s running balance.");
  if (context.budgetMinor && context.totalMinor >= context.budgetMinor * 0.8) {
    suggestions.push(
      "You have used at least 80% of the trip budget. Check the latest costs before booking more.",
    );
  }
  if (me && me.netMinor < 0) {
    suggestions.push(`Your balance is ${Math.abs(me.netMinor)} minor units to pay back.`);
  } else if (me && me.netMinor > 0) {
    suggestions.push(`You have ${me.netMinor} minor units to collect from the group.`);
  }
  if (remainingDays <= 1)
    suggestions.push("The trip is nearly complete. Review balances and plan the final settle-up.");
  if (!suggestions.length)
    suggestions.push(
      "Route, roster and ledger are in good shape. Keep adding costs as the trip unfolds.",
    );
  return suggestions.slice(0, 4);
}
