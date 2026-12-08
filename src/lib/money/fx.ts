import { minorDigits } from "./format";

/**
 * Foreign-currency expenses are stored twice: what was actually paid (e.g. $40.00)
 * and its value in the trip currency, which is what every balance uses. The
 * conversion is pure integer arithmetic on the rate's decimal digits, so the same
 * inputs always give the same paisa on the client preview and on the server.
 */

/** "92.73" → 9273 / 100. Positive decimals only, at most 10 fractional digits. */
export function parseRate(rate: string): { num: bigint; den: bigint } | null {
  const s = rate.trim();
  if (!/^\d{1,9}(\.\d{1,10})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const num = BigInt(whole + frac);
  if (num === 0n) return null;
  return { num, den: 10n ** BigInt(frac.length) };
}

/**
 * Convert an amount in `from` minor units to `to` minor units at `rate`
 * (1 unit of `from` = `rate` units of `to`). Rounds half up to the nearest minor unit.
 * Returns null for an invalid rate or a result too large to store safely.
 */
export function convertMinor(
  originalMinor: number,
  from: string,
  to: string,
  rate: string,
): number | null {
  const r = parseRate(rate);
  if (!r || !Number.isSafeInteger(originalMinor) || originalMinor <= 0) return null;
  const n = BigInt(originalMinor) * r.num * 10n ** BigInt(minorDigits(to));
  const d = r.den * 10n ** BigInt(minorDigits(from));
  const rounded = (2n * n + d) / (2n * d);
  const out = Number(rounded);
  return Number.isSafeInteger(out) && out > 0 ? out : null;
}

/** A rate as a short display string: 92.73 → "92.73", 0.0108 → "0.0108". */
export function formatRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return "";
  const digits = rate >= 100 ? 2 : rate >= 1 ? 4 : 6;
  return rate.toFixed(digits).replace(/\.?0+$/, "");
}
