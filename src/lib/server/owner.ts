import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Sign-in. Two accounts share one signed, httpOnly cookie:
 *
 * - The owner (OWNER_PASSWORD in the server environment) can change or delete any
 *   saved request and read every message.
 * - The demo owner, whose password is shown on the site so judges and testers can
 *   try the owner's side, gets the same tools inside a sandbox: only requests saved
 *   while signed in as the demo, and only messages sent to the demo inbox. It never
 *   sees real clients' messages and can't change anyone else's saved requests.
 *
 * DEMO_PASSWORD sets the demo password (default below); DEMO_ACCOUNT=off turns it off.
 */

export const OWNER_COOKIE = "br_owner";
export type Role = "owner" | "demo";

const OWNER_DAYS = 7;
const DEMO_DAYS = 1;
const DEFAULT_DEMO_PASSWORD = "briefready-demo";

export function ownerConfigured(): boolean {
  return Boolean(process.env.OWNER_PASSWORD);
}

export function demoPassword(): string {
  return process.env.DEMO_PASSWORD || DEFAULT_DEMO_PASSWORD;
}

/** The demo is on unless turned off, and never if its password would be the owner's. */
export function demoEnabled(): boolean {
  if (process.env.DEMO_ACCOUNT === "off") return false;
  return demoPassword() !== process.env.OWNER_PASSWORD;
}

// Without an owner password there is still a secret for demo cookies, made per server process.
const g = globalThis as unknown as { __brSecret?: string };
function secret(): string {
  return process.env.OWNER_SECRET || process.env.OWNER_PASSWORD || (g.__brSecret ??= randomBytes(32).toString("hex"));
}

function sign(role: Role, exp: number): string {
  return createHmac("sha256", secret()).update(`briefready-${role}:${exp}`).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** Which account a password belongs to, if any. The owner's is checked first. */
export function checkPassword(attempt: string): Role | null {
  const real = process.env.OWNER_PASSWORD;
  if (real && safeEqual(attempt, real)) return "owner";
  if (demoEnabled() && safeEqual(attempt, demoPassword())) return "demo";
  return null;
}

export function makeToken(role: Role = "owner", now = Date.now()): { value: string; maxAge: number } {
  const days = role === "owner" ? OWNER_DAYS : DEMO_DAYS;
  const exp = now + days * 24 * 60 * 60 * 1000;
  // The owner's token keeps its original two-part form, so existing sign-ins stay valid.
  const value = role === "owner" ? `${exp}.${sign("owner", exp)}` : `demo.${exp}.${sign("demo", exp)}`;
  return { value, maxAge: days * 24 * 60 * 60 };
}

export function roleFromToken(token: string | undefined, now = Date.now()): Role | null {
  if (!token) return null;
  const parts = token.split(".");
  const [role, expRaw, sig]: [Role, string, string] =
    parts.length === 2 ? ["owner", parts[0], parts[1]] : parts.length === 3 && parts[0] === "demo" ? ["demo", parts[1], parts[2]] : ["owner", "", ""];
  const exp = Number(expRaw);
  if (!exp || !sig || exp < now) return null;
  if (role === "owner" && !ownerConfigured()) return null;
  if (role === "demo" && !demoEnabled()) return null;
  return safeEqual(sig, sign(role, exp)) ? role : null;
}

/** Kept for the owner's own checks: true only for the real owner. */
export function verifyToken(token: string | undefined, now = Date.now()): boolean {
  return roleFromToken(token, now) === "owner";
}

export async function signedInAs(): Promise<Role | null> {
  const store = await cookies();
  return roleFromToken(store.get(OWNER_COOKIE)?.value);
}

/** True only for the real owner. */
export async function isOwner(): Promise<boolean> {
  return (await signedInAs()) === "owner";
}

/** Who may change something: the owner always; the demo owner only what was made in the demo. */
export function mayEdit(role: Role | null, thing: { demo?: boolean } | null | undefined): boolean {
  return role === "owner" || (role === "demo" && Boolean(thing?.demo));
}
