/**
 * Sliding-window rate limiter kept in memory.
 *
 * The app runs as a single server instance (see README "Deployment"), so an
 * in-process limiter is enough to stop one client from, say, creating
 * thousands of guest accounts or guessing join codes. With several instances
 * each would count separately; move the counts to Postgres or Redis then.
 */
export interface RateLimiter {
  /** Records an attempt for `key`. `ok: false` means it is over the limit and was not counted. */
  hit(key: string, now?: number): { ok: boolean; retryAfterMs: number };
}

export function createRateLimiter({
  limit,
  windowMs,
  maxKeys = 10_000,
}: {
  limit: number;
  windowMs: number;
  /** Upper bound on tracked keys, so memory can't grow without limit. */
  maxKeys?: number;
}): RateLimiter {
  const hits = new Map<string, number[]>();

  return {
    hit(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return { ok: false, retryAfterMs: windowMs - (now - recent[0]) };
      }
      recent.push(now);
      // Re-insert so the Map's order is least-recently-used first.
      hits.delete(key);
      hits.set(key, recent);
      if (hits.size > maxKeys) hits.delete(hits.keys().next().value!);
      return { ok: true, retryAfterMs: 0 };
    },
  };
}

/**
 * The client's IP from proxy headers. Azure App Service puts the client first
 * in X-Forwarded-For, sometimes with a port ("203.0.113.7:51234").
 */
export function clientIp(headers: Pick<Headers, "get">): string {
  const first =
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip")?.trim();
  if (!first) return "unknown";
  // IPv4 with a port: one colon. IPv6 ("[2001:db8::1]:443" or bare) keeps its colons.
  if (first.startsWith("[")) return first.slice(1, first.indexOf("]"));
  return first.split(":").length === 2 ? first.split(":")[0] : first;
}
