import { cookies } from "next/headers";
import { checkPassword, isOwner, makeToken, OWNER_COOKIE, ownerConfigured } from "@/lib/server/owner";
import { clientIp, limiter } from "@/lib/server/validate";

// Five wrong passwords per address in 15 minutes; correct ones don’t count.
const failedSignIns = limiter("signin", 5, 15 * 60 * 1000);

/** Is the person viewing the site signed in as the owner? */
export async function GET() {
  // Optional direct contact links, shown to clients in the message panel.
  const whatsapp = (process.env.OWNER_WHATSAPP ?? "").replace(/\D/g, "") || null;
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.OWNER_EMAIL ?? "") ? process.env.OWNER_EMAIL! : null;
  return Response.json(
    { owner: await isOwner(), configured: ownerConfigured(), contact: { whatsapp, email } },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Owner sign-in. */
export async function POST(request: Request) {
  if (!ownerConfigured()) {
    return Response.json({ error: "Owner sign-in isn’t set up on this server yet." }, { status: 503 });
  }
  const ip = clientIp(request);
  if (await failedSignIns.blocked(ip)) {
    return Response.json({ error: "Too many attempts. Wait 15 minutes and try again." }, { status: 429 });
  }
  const body = (await request.json().catch(() => ({}))) as { password?: unknown };
  const password = typeof body.password === "string" ? body.password : "";
  if (!checkPassword(password)) {
    await failedSignIns.hit(ip);
    return Response.json({ error: "That password isn’t right." }, { status: 401 });
  }
  const token = makeToken();
  const store = await cookies();
  store.set(OWNER_COOKIE, token.value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: token.maxAge,
  });
  return Response.json({ owner: true });
}

/** Owner sign-out. */
export async function DELETE() {
  const store = await cookies();
  store.delete(OWNER_COOKIE);
  return Response.json({ owner: false });
}
