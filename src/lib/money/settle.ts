import type { Transfer } from "./types";

/** Largest group the exact optimiser handles (2^n subsets). Beyond it, greedy. */
export const EXACT_LIMIT = 18;

interface Party {
  id: string;
  net: number;
}

/**
 * Settle a group with greedy matching: the biggest debtor pays the biggest
 * creditor until everyone is square. Uses at most (k − 1) payments for k people.
 */
function greedy(parties: Party[]): Transfer[] {
  const creditors = parties.filter((p) => p.net > 0).map((p) => ({ ...p }));
  const debtors = parties.filter((p) => p.net < 0).map((p) => ({ id: p.id, net: -p.net }));
  const sortDesc = (a: Party, b: Party) =>
    b.net === a.net ? a.id.localeCompare(b.id) : b.net - a.net;

  const transfers: Transfer[] = [];
  creditors.sort(sortDesc);
  debtors.sort(sortDesc);
  while (creditors.length && debtors.length) {
    const c = creditors[0];
    const d = debtors[0];
    const amount = Math.min(c.net, d.net);
    transfers.push({ fromId: d.id, toId: c.id, amountMinor: amount });
    c.net -= amount;
    d.net -= amount;
    if (c.net === 0) creditors.shift();
    if (d.net === 0) debtors.shift();
    creditors.sort(sortDesc);
    debtors.sort(sortDesc);
  }
  return transfers;
}

/**
 * Minimum-transaction debt simplification.
 *
 * The fewest payments that settle a group equals (people with a non-zero
 * balance) − (the maximum number of disjoint zero-sum subgroups). We find
 * that partition exactly with a subset DP (O(2^n · n)), then settle each
 * subgroup greedily, which needs exactly (size − 1) payments for a subgroup
 * that cannot be split further. Circular debts (A→B→C→A) cancel out entirely.
 *
 * Above EXACT_LIMIT people with non-zero balances we fall back to greedy,
 * which is still at most (n − 1) payments.
 */
export function simplifyDebts(nets: { id: string; net: number }[]): Transfer[] {
  const parties = nets
    .filter((p) => p.net !== 0)
    .map((p) => ({ id: p.id, net: p.net }))
    .sort((a, b) => a.id.localeCompare(b.id));

  const total = parties.reduce((s, p) => s + p.net, 0);
  if (total !== 0) throw new Error(`Balances do not sum to zero (off by ${total})`);
  if (parties.length === 0) return [];
  if (parties.length > EXACT_LIMIT) return greedy(parties);

  const n = parties.length;
  const size = 1 << n;
  const sum = new Float64Array(size);
  const dp = new Int32Array(size);
  const choice = new Int8Array(size);

  for (let mask = 1; mask < size; mask++) {
    const low = 31 - Math.clz32(mask & -mask);
    sum[mask] = sum[mask & (mask - 1)] + parties[low].net;
    let best = -1;
    let bestI = -1;
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue;
      const v = dp[mask ^ (1 << i)];
      if (v > best) {
        best = v;
        bestI = i;
      }
    }
    dp[mask] = best + (sum[mask] === 0 ? 1 : 0);
    choice[mask] = bestI;
  }

  // Walk back from the full set; every zero-sum mask on the chain closes a group.
  const groups: Party[][] = [];
  let mask = size - 1;
  let current: Party[] = [];
  while (mask) {
    const i = choice[mask];
    current.push(parties[i]);
    mask ^= 1 << i;
    if (sum[mask] === 0) {
      groups.push(current);
      current = [];
    }
  }

  return groups.flatMap((g) => greedy(g));
}

/**
 * How many payments people would make WITHOUT simplification: everyone pays
 * back each person who covered them, netted per pair. Used for the
 * "12 payments → 3" comparison on the settlement screen.
 */
export function pairwiseTransferCount(debts: Map<string, number>): number {
  // debts key: "from→to", value: amount owed.
  const net = new Map<string, number>();
  for (const [key, amount] of debts) {
    const [from, to] = key.split("→");
    const [a, b] = from < to ? [from, to] : [to, from];
    const k = `${a}→${b}`;
    const signed = from < to ? amount : -amount;
    net.set(k, (net.get(k) ?? 0) + signed);
  }
  let count = 0;
  for (const v of net.values()) if (v !== 0) count++;
  return count;
}
