import { CURRENCIES } from "@/lib/constants";
import { formatRate } from "@/lib/money";
import { getSessionUser } from "@/server/session";

export const dynamic = "force-dynamic";

/**
 * Today's reference rate (European Central Bank, via the keyless Frankfurter API).
 * Only used to pre-fill the exchange-rate box: the person can always type their own,
 * and if this service is down the form simply asks for the rate.
 */
const cache = new Map<string, { rate: string; date: string; at: number }>();
const TTL = 6 * 60 * 60 * 1000;
const known = new Set<string>(CURRENCIES);

export async function GET(request: Request) {
  if (!(await getSessionUser())) return Response.json({ error: "Please sign in" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const from = (params.get("from") ?? "").toUpperCase();
  const to = (params.get("to") ?? "").toUpperCase();
  if (!known.has(from) || !known.has(to) || from === to) {
    return Response.json({ error: "Unsupported currency" }, { status: 400 });
  }

  const key = `${from}-${to}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL)
    return Response.json({ rate: hit.rate, date: hit.date, source: "ECB" });

  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`, {
      signal: AbortSignal.timeout(3000),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`FX ${res.status}`);
    const data = (await res.json()) as { date?: string; rates?: Record<string, number> };
    const value = data.rates?.[to];
    if (typeof value !== "number" || !(value > 0)) throw new Error("FX: no rate");
    const entry = { rate: formatRate(value), date: data.date ?? "", at: Date.now() };
    cache.set(key, entry);
    return Response.json({ rate: entry.rate, date: entry.date, source: "ECB" });
  } catch {
    // Not fatal: the form falls back to asking for the rate.
    return Response.json(
      { error: "Couldn't fetch today's rate — type the rate you got." },
      { status: 503 },
    );
  }
}
