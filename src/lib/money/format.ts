const digitsCache = new Map<string, number>();

/** Number of minor-unit digits for a currency (INR → 2, JPY → 0). */
export function minorDigits(currency: string): number {
  let d = digitsCache.get(currency);
  if (d === undefined) {
    try {
      d =
        new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
          .maximumFractionDigits ?? 2;
    } catch {
      d = 2;
    }
    digitsCache.set(currency, d);
  }
  return d;
}

/**
 * Parse a user-typed amount ("1,200.5", "₹ 99") into integer minor units
 * without floating point error. Returns null if it is not a valid amount.
 */
export function parseAmount(input: string, currency: string): number | null {
  const cleaned = input.replace(/[^\d.-]/g, "");
  if (!/^-?\d*(\.\d*)?$/.test(cleaned) || cleaned === "" || cleaned === "." || cleaned === "-") {
    return null;
  }
  const digits = minorDigits(currency);
  const negative = cleaned.startsWith("-");
  const [whole = "0", frac = ""] = cleaned.replace("-", "").split(".");
  if (frac.length > digits) return null;
  const minor = Number(whole || "0") * 10 ** digits + Number(frac.padEnd(digits, "0") || "0");
  if (!Number.isSafeInteger(minor)) return null;
  return negative ? -minor : minor;
}

/** Minor units → plain decimal string for inputs ("1200.50" → "1200.5"). */
export function toInputValue(minor: number, currency: string): string {
  const digits = minorDigits(currency);
  const value = minor / 10 ** digits;
  return digits === 0 ? String(value) : value.toFixed(digits).replace(/\.?0+$/, "");
}

const formatters = new Map<string, Intl.NumberFormat>();

/** "₹1,700" / "₹1,700.50". Whole amounts drop the decimals for readability. */
export function formatMoney(
  minor: number,
  currency: string,
  opts: { sign?: boolean; compact?: boolean } = {},
): string {
  const digits = minorDigits(currency);
  const value = minor / 10 ** digits;
  const whole = minor % 10 ** digits === 0;
  const key = `${currency}|${whole}|${opts.compact}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", {
      style: "currency",
      currency,
      minimumFractionDigits: whole ? 0 : digits,
      maximumFractionDigits: opts.compact ? 1 : digits,
      notation: opts.compact ? "compact" : "standard",
    });
    formatters.set(key, f);
  }
  const text = f.format(Math.abs(value));
  if (value < 0) return `−${text}`;
  if (opts.sign && value > 0) return `+${text}`;
  return text;
}
