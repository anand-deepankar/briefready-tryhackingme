/**
 * Fixed-window rate limiting with a pluggable counter store.
 * The server uses Redis, so every server instance shares one count;
 * without Redis (or if it fails) it falls back to this instance's memory.
 */

export interface CounterStore {
  /** Adds one to the counter and returns the new value. The counter expires after ttlMs. */
  incr(key: string, ttlMs: number): Promise<number>;
  /** The counter's current value, 0 if none. */
  get(key: string): Promise<number>;
}

export function memoryStore(maxKeys = 5000): CounterStore {
  const counts = new Map<string, { n: number; expires: number }>();
  const live = (key: string, now: number) => {
    const c = counts.get(key);
    if (c && c.expires <= now) counts.delete(key);
    return counts.get(key);
  };
  return {
    async incr(key, ttlMs) {
      const now = Date.now();
      if (counts.size >= maxKeys) {
        for (const [k, v] of counts) if (v.expires <= now) counts.delete(k);
        if (counts.size >= maxKeys) counts.clear();
      }
      const c = live(key, now) ?? { n: 0, expires: now + ttlMs };
      c.n += 1;
      counts.set(key, c);
      return c.n;
    },
    async get(key) {
      return live(key, Date.now())?.n ?? 0;
    },
  };
}

export interface Limiter {
  /** Counts one attempt for this key. True when the attempt goes over the limit. */
  hit(key: string): Promise<boolean>;
  /** True when the key has already used its whole allowance, without counting anything. */
  blocked(key: string): Promise<boolean>;
}

export function createLimiter(
  stores: { primary: CounterStore | null; fallback: CounterStore },
  name: string,
  limit: number,
  windowMs: number,
  now: () => number = Date.now,
): Limiter {
  const slot = (key: string) => `br:rl:${name}:${key}:${Math.floor(now() / windowMs)}`;
  async function run<T>(fn: (s: CounterStore) => Promise<T>): Promise<T> {
    if (stores.primary) {
      try {
        return await fn(stores.primary);
      } catch {
        // Shared store unreachable: keep protecting this instance at least.
      }
    }
    return fn(stores.fallback);
  }
  return {
    hit: (key) => run(async (s) => (await s.incr(slot(key), windowMs)) > limit),
    blocked: (key) => run(async (s) => (await s.get(slot(key))) >= limit),
  };
}
