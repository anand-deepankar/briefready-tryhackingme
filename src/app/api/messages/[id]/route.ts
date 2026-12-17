import { addMessage, deleteThread, getThread, saveThread, THREAD_ID } from "@/lib/server/messages";
import { mayEdit, signedInAs } from "@/lib/server/owner";

type Ctx = { params: Promise<{ id: string }> };

const ownerOnly = () => Response.json({ error: "Only the owner can do this." }, { status: 403 });
const notFound = () => Response.json({ error: "Conversation not found." }, { status: 404 });

/** Owner: open a conversation (marks it read). The demo owner: demo conversations only. */
export async function GET(_request: Request, { params }: Ctx) {
  const role = await signedInAs();
  if (!role) return ownerOnly();
  const { id } = await params;
  if (!THREAD_ID.test(id)) return notFound();
  const thread = await getThread(id);
  if (!thread || !mayEdit(role, thread)) return notFound();
  const read = { ...thread, unreadForOwner: 0 };
  if (thread.unreadForOwner) await saveThread(read);
  const { tokenHash, ...safe } = read;
  void tokenHash;
  return Response.json({ thread: safe }, { headers: { "Cache-Control": "no-store" } });
}

/** Owner: reply. */
export async function POST(request: Request, { params }: Ctx) {
  const role = await signedInAs();
  if (!role) return ownerOnly();
  const { id } = await params;
  if (!THREAD_ID.test(id)) return notFound();
  const thread = await getThread(id);
  if (!thread || !mayEdit(role, thread)) return notFound();
  const body = (await request.json().catch(() => ({}))) as { text?: unknown };
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
  if (!text) return Response.json({ error: "Write a reply first." }, { status: 400 });
  const next = { ...addMessage(thread, "owner", text), unreadForOwner: 0 };
  await saveThread(next);
  const { tokenHash, ...safe } = next;
  void tokenHash;
  return Response.json({ thread: safe });
}

/** Owner: delete a conversation. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const role = await signedInAs();
  if (!role) return ownerOnly();
  const { id } = await params;
  if (!THREAD_ID.test(id)) return notFound();
  const thread = await getThread(id);
  if (!thread || !mayEdit(role, thread)) return notFound();
  return (await deleteThread(id)) ? Response.json({ ok: true }) : notFound();
}
