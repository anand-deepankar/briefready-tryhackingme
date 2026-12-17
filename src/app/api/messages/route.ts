import {
  addMessage,
  clientView,
  createThread,
  getThread,
  listThreads,
  saveThread,
  THREAD_ID,
  tokenMatches,
} from "@/lib/server/messages";
import { signedInAs } from "@/lib/server/owner";
import { getEntry, ID_PATTERN } from "@/lib/server/store";
import { clientIp, limiter } from "@/lib/server/validate";

const messages = limiter("messages", 15, 10 * 60 * 1000);
const noStore = { "Cache-Control": "no-store" };

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
const cleanText = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * GET ?thread=ID&token=T  → a client's own conversation.
 * GET (no params)         → the owner's inbox (owner only).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("thread");
  const token = params.get("token");

  if (id || token) {
    if (!id || !token || !THREAD_ID.test(id)) return Response.json({ error: "Conversation not found." }, { status: 404 });
    const thread = await getThread(id);
    if (!thread || !tokenMatches(thread, token)) {
      return Response.json({ error: "Conversation not found." }, { status: 404 });
    }
    if (thread.unreadForClient) await saveThread({ ...thread, unreadForClient: 0 });
    return Response.json({ thread: clientView(thread) }, { headers: noStore });
  }

  const role = await signedInAs();
  if (!role) {
    return Response.json({ error: "Only the owner can see the inbox." }, { status: 403 });
  }
  // The demo owner sees the demo inbox only, never real clients' messages.
  const threads = (await listThreads()).filter((t) => role === "owner" || t.demo);
  return Response.json(
    { threads, unread: threads.reduce((n, t) => n + t.unreadForOwner, 0) },
    { headers: noStore },
  );
}

/** A client starts a conversation or adds to their own. */
export async function POST(request: Request) {
  if (await messages.hit(clientIp(request))) {
    return Response.json({ error: "Too many messages in a short time. Wait a few minutes and try again." }, { status: 429 });
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  // Hidden field that people never fill in; bots usually do.
  if (clean(body.website, 200)) return Response.json({ ok: true });

  const text = cleanText(body.text, 2000);
  if (!text) return Response.json({ error: "Write a message first." }, { status: 400 });

  const threadId = clean(body.threadId, 40);
  const token = clean(body.token, 100);
  if (threadId || token) {
    if (!THREAD_ID.test(threadId) || !token) return Response.json({ error: "Conversation not found." }, { status: 404 });
    const thread = await getThread(threadId);
    if (!thread || !tokenMatches(thread, token)) {
      return Response.json({ error: "Conversation not found." }, { status: 404 });
    }
    const next = addMessage(thread, "client", text);
    await saveThread(next);
    return Response.json({ thread: clientView(next) }, { headers: noStore });
  }

  const name = clean(body.name, 80) || "A client";
  const contact = clean(body.contact, 120);
  if (!contact) {
    return Response.json({ error: "Add an email or phone number so the owner can reply to you." }, { status: 400 });
  }
  const entryId = clean(body.entryId, 40);
  const entry = entryId && ID_PATTERN.test(entryId) ? await getEntry(entryId) : null;
  const { thread, token: newToken } = await createThread({
    name,
    contact,
    text,
    entryId: entry ? entry.id : null,
    entryTitle: entry ? entry.title : null,
    // To the demo inbox: sent in demo mode, or about a request saved in the demo.
    demo: body.demo === true || Boolean(entry?.demo),
  });
  return Response.json({ thread: clientView(thread), threadId: thread.id, token: newToken }, { headers: noStore });
}
