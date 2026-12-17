import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

const load = async () => {
  vi.resetModules();
  return import("./owner");
};

describe("sign-in roles", () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.OWNER_PASSWORD = "real-owner-secret";
    delete process.env.DEMO_PASSWORD;
    delete process.env.DEMO_ACCOUNT;
    delete process.env.OWNER_SECRET;
  });
  afterEach(() => {
    process.env = { ...env };
  });

  it("tells the owner and the demo owner apart by password", async () => {
    const o = await load();
    expect(o.checkPassword("real-owner-secret")).toBe("owner");
    expect(o.checkPassword("briefready-demo")).toBe("demo");
    expect(o.checkPassword("guess")).toBeNull();
  });

  it("a demo cookie never counts as the owner", async () => {
    const o = await load();
    const demo = o.makeToken("demo").value;
    const owner = o.makeToken("owner").value;
    expect(o.roleFromToken(demo)).toBe("demo");
    expect(o.verifyToken(demo)).toBe(false);
    expect(o.roleFromToken(owner)).toBe("owner");
    // Relabelling a demo token as the owner's breaks its signature.
    const [, exp, sig] = demo.split(".");
    expect(o.roleFromToken(`${exp}.${sig}`)).toBeNull();
    expect(o.roleFromToken(`demo.${owner}`)).toBeNull();
  });

  it("expired or tampered tokens are refused", async () => {
    const o = await load();
    const old = o.makeToken("demo", Date.now() - 3 * 24 * 3600 * 1000).value;
    expect(o.roleFromToken(old)).toBeNull();
    expect(o.roleFromToken(o.makeToken("demo").value + "x")).toBeNull();
    expect(o.roleFromToken(undefined)).toBeNull();
  });

  it("the demo can be turned off, and never shares the owner's password", async () => {
    process.env.DEMO_ACCOUNT = "off";
    let o = await load();
    expect(o.demoEnabled()).toBe(false);
    expect(o.checkPassword("briefready-demo")).toBeNull();
    delete process.env.DEMO_ACCOUNT;
    process.env.DEMO_PASSWORD = "real-owner-secret";
    o = await load();
    expect(o.demoEnabled()).toBe(false);
    expect(o.checkPassword("real-owner-secret")).toBe("owner");
  });

  it("works with no owner password set (local runs)", async () => {
    delete process.env.OWNER_PASSWORD;
    const o = await load();
    expect(o.checkPassword("briefready-demo")).toBe("demo");
    expect(o.roleFromToken(o.makeToken("demo").value)).toBe("demo");
    expect(o.roleFromToken(o.makeToken("owner").value)).toBeNull();
  });

  it("the demo owner may change only demo things", async () => {
    const o = await load();
    expect(o.mayEdit("owner", { demo: false })).toBe(true);
    expect(o.mayEdit("demo", { demo: true })).toBe(true);
    expect(o.mayEdit("demo", {})).toBe(false);
    expect(o.mayEdit("demo", null)).toBe(false);
    expect(o.mayEdit(null, { demo: true })).toBe(false);
  });
});
