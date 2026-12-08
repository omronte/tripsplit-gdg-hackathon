const ZERO = BigInt(0);

/**
 * Split an integer total into integer parts proportional to `weights`
 * using the largest-remainder method. The parts ALWAYS sum to `total`.
 *
 * Ties in the remainder are broken by position (earlier index first),
 * so the same input always produces the same output.
 *
 * allocate(10000, [1, 1, 1]) → [3334, 3333, 3333]
 */
export function allocate(total: number, weights: number[]): number[] {
  if (!Number.isSafeInteger(total)) throw new RangeError("total must be a safe integer");
  if (weights.length === 0) {
    if (total === 0) return [];
    throw new RangeError("cannot allocate a non-zero total across nobody");
  }
  for (const w of weights) {
    if (!Number.isFinite(w) || w < 0) throw new RangeError("weights must be non-negative numbers");
  }
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weightSum <= 0) throw new RangeError("weights must not all be zero");

  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);

  // Use BigInt for the exact products so large totals never lose precision.
  const scale = 1_000_000;
  const scaledWeights = weights.map((w) => BigInt(Math.round(w * scale)));
  const scaledSum = scaledWeights.reduce((a, b) => a + b, ZERO);
  const bigAbs = BigInt(abs);

  const parts: number[] = [];
  const remainders: { index: number; remainder: bigint }[] = [];
  let assigned = ZERO;
  scaledWeights.forEach((w, index) => {
    const product = bigAbs * w;
    const floor = product / scaledSum;
    parts.push(Number(floor));
    assigned += floor;
    remainders.push({ index, remainder: product % scaledSum });
  });

  let leftover = Number(bigAbs - assigned);
  remainders.sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
  );
  for (let i = 0; leftover > 0; i = (i + 1) % remainders.length) {
    // Only give extra units to people with a non-zero weight.
    if (scaledWeights[remainders[i].index] === ZERO) continue;
    parts[remainders[i].index] += 1;
    leftover -= 1;
  }

  return sign === 1 ? parts : parts.map((p) => (p === 0 ? 0 : -p));
}
