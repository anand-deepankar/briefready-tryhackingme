import { describe, expect, test } from "vitest";
import { createLimiter, memoryStore, type CounterStore } from "./ratelimit";

const failing: CounterStore = {
  incr: async () => {
    throw new Error("redis down");
  },
  get: async () => {
    throw new Error("redis down");
  },
};

describe("rate limiter", () => {
  test("allows the limit, then blocks", async () => {
    const l = createLimiter({ primary: null, fallback: memoryStore() }, "t", 3, 60_000);
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await l.hit("1.2.3.4"));
    expect(results).toEqual([false, false, false, true, true]);
    expect(await l.hit("5.6.7.8")).toBe(false);
  });

  test("blocked() reports a used-up allowance without counting", async () => {
    const l = createLimiter({ primary: null, fallback: memoryStore() }, "t", 2, 60_000);
    expect(await l.blocked("ip")).toBe(false);
    await l.hit("ip");
    expect(await l.blocked("ip")).toBe(false);
    await l.hit("ip");
    expect(await l.blocked("ip")).toBe(true);
    expect(await l.blocked("ip")).toBe(true);
  });

  test("a new window starts fresh", async () => {
    let t = 1_000_000;
    const l = createLimiter({ primary: null, fallback: memoryStore() }, "t", 1, 60_000, () => t);
    expect(await l.hit("ip")).toBe(false);
    expect(await l.hit("ip")).toBe(true);
    t += 60_000;
    expect(await l.hit("ip")).toBe(false);
  });

  test("two server instances sharing one store share one count", async () => {
    const shared = memoryStore();
    const serverA = createLimiter({ primary: shared, fallback: memoryStore() }, "signin", 5, 60_000);
    const serverB = createLimiter({ primary: shared, fallback: memoryStore() }, "signin", 5, 60_000);
    for (let i = 0; i < 3; i++) await serverA.hit("ip");
    for (let i = 0; i < 2; i++) await serverB.hit("ip");
    expect(await serverA.blocked("ip")).toBe(true);
    expect(await serverB.hit("ip")).toBe(true);
  });

  test("falls back to local memory when the shared store fails", async () => {
    const l = createLimiter({ primary: failing, fallback: memoryStore() }, "t", 1, 60_000);
    expect(await l.hit("ip")).toBe(false);
    expect(await l.hit("ip")).toBe(true);
    expect(await l.blocked("ip")).toBe(true);
  });

  test("different limiters don't share counts", async () => {
    const store = memoryStore();
    const a = createLimiter({ primary: store, fallback: memoryStore() }, "analyse", 1, 60_000);
    const b = createLimiter({ primary: store, fallback: memoryStore() }, "messages", 1, 60_000);
    await a.hit("ip");
    expect(await b.hit("ip")).toBe(false);
  });
});
