import { describe, expect, it } from "vitest";
import { clientIp, createRateLimiter } from "./rate-limit";

describe("createRateLimiter", () => {
  it("allows up to the limit inside the window, then refuses", () => {
    const rl = createRateLimiter({ limit: 3, windowMs: 1000 });
    expect([0, 10, 20].map((t) => rl.hit("a", t).ok)).toEqual([true, true, true]);
    expect(rl.hit("a", 30)).toEqual({ ok: false, retryAfterMs: 970 });
  });

  it("frees a slot as old attempts leave the window", () => {
    const rl = createRateLimiter({ limit: 2, windowMs: 1000 });
    rl.hit("a", 0);
    rl.hit("a", 500);
    expect(rl.hit("a", 999).ok).toBe(false);
    expect(rl.hit("a", 1000).ok).toBe(true);
  });

  it("does not count refused attempts", () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
    rl.hit("a", 0);
    for (let t = 1; t < 1000; t += 100) rl.hit("a", t);
    expect(rl.hit("a", 1000).ok).toBe(true);
  });

  it("counts each key separately", () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(rl.hit("a", 0).ok).toBe(true);
    expect(rl.hit("b", 0).ok).toBe(true);
    expect(rl.hit("a", 1).ok).toBe(false);
  });

  it("forgets the least recently used key beyond maxKeys", () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 2 });
    rl.hit("a", 0);
    rl.hit("b", 0);
    rl.hit("c", 0); // evicts "a"
    expect(rl.hit("a", 1).ok).toBe(true);
    expect(rl.hit("c", 1).ok).toBe(false);
  });
});

describe("clientIp", () => {
  const h = (values: Record<string, string>) => new Headers(values);

  it("takes the first X-Forwarded-For address and drops an IPv4 port", () => {
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.7:51234, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.7" }))).toBe("203.0.113.7");
  });

  it("keeps IPv6 addresses intact", () => {
    expect(clientIp(h({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
    expect(clientIp(h({ "x-forwarded-for": "[2001:db8::1]:443" }))).toBe("2001:db8::1");
  });

  it("falls back to X-Real-IP, then 'unknown'", () => {
    expect(clientIp(h({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(h({}))).toBe("unknown");
  });
});
