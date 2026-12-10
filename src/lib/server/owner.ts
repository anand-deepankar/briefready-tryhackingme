import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Owner sign-in. Set OWNER_PASSWORD in the server environment (Vercel → Settings →
 * Environment Variables). The owner gets a signed, httpOnly cookie; nobody else can
 * edit or delete saved requests.
 */

export const OWNER_COOKIE = "br_owner";
const DAYS = 7;

export function ownerConfigured(): boolean {
  return Boolean(process.env.OWNER_PASSWORD);
}

function secret(): string {
  return process.env.OWNER_SECRET || process.env.OWNER_PASSWORD || "";
}

function sign(exp: number): string {
  return createHmac("sha256", secret()).update(`briefready-owner:${exp}`).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function checkPassword(attempt: string): boolean {
  const real = process.env.OWNER_PASSWORD;
  if (!real) return false;
  return safeEqual(attempt, real);
}

export function makeToken(now = Date.now()): { value: string; maxAge: number } {
  const exp = now + DAYS * 24 * 60 * 60 * 1000;
  return { value: `${exp}.${sign(exp)}`, maxAge: DAYS * 24 * 60 * 60 };
}

export function verifyToken(token: string | undefined, now = Date.now()): boolean {
  if (!token || !ownerConfigured()) return false;
  const [expRaw, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!exp || !sig || exp < now) return false;
  return safeEqual(sig, sign(exp));
}

export async function isOwner(): Promise<boolean> {
  const store = await cookies();
  return verifyToken(store.get(OWNER_COOKIE)?.value);
}
