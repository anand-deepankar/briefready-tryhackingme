import { buildEntry } from "@/lib/history";
import { mayEdit, signedInAs } from "@/lib/server/owner";
import { deleteEntry, getEntry, ID_PATTERN, saveEntry } from "@/lib/server/store";
import { SessionEdits } from "@/lib/server/validate";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => Response.json({ error: "That request isn’t in the history any more." }, { status: 404 });
const ownerOnly = () =>
  Response.json(
    { error: "Only the owner can change this saved request. The demo owner can change only requests saved in the demo." },
    { status: 403 },
  );

export async function GET(_request: Request, { params }: Ctx) {
  const { id } = await params;
  if (!ID_PATTERN.test(id)) return notFound();
  const entry = await getEntry(id);
  if (!entry) return notFound();
  // "owner" here means "may change this request": the owner, or the demo owner for a demo request.
  const owner = mayEdit(await signedInAs(), entry);
  if (owner) return Response.json({ entry, owner }, { headers: { "Cache-Control": "no-store" } });
  // Viewers see the review, never the client's raw replies, pending answers, the answer link or the quote.
  const { replies, pendingProposals, handledProposals, replyLink, quote, ...session } = entry.session;
  void replies;
  void pendingProposals;
  void handledProposals;
  void replyLink;
  void quote;
  return Response.json({ entry: { ...entry, session }, owner }, { headers: { "Cache-Control": "no-store" } });
}

/** Owner only: save changes to a saved request's review, brief, checklist or questions. */
export async function PUT(request: Request, { params }: Ctx) {
  const role = await signedInAs();
  if (!role) return ownerOnly();
  const { id } = await params;
  if (!ID_PATTERN.test(id)) return notFound();
  const entry = await getEntry(id);
  if (!entry) return notFound();
  if (!mayEdit(role, entry)) return ownerOnly();
  const raw = await request.text();
  if (raw.length > 200_000) return Response.json({ error: "That change is too large to save." }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Send the changes as JSON." }, { status: 400 });
  }
  const parsed = SessionEdits.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Those changes aren’t in the expected format." }, { status: 400 });
  // The analysed request text is never replaced here; only the owner's edits are.
  const session = { ...entry.session, ...parsed.data };
  const next = buildEntry(id, session, Date.now(), entry);
  await saveEntry(next);
  return Response.json({ ok: true, updatedAt: next.updatedAt });
}

/** Owner only: remove a request from the history. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const role = await signedInAs();
  if (!role) return ownerOnly();
  const { id } = await params;
  if (!ID_PATTERN.test(id)) return notFound();
  const entry = await getEntry(id);
  if (!entry) return notFound();
  if (!mayEdit(role, entry)) return ownerOnly();
  const removed = await deleteEntry(id);
  return removed ? Response.json({ ok: true }) : notFound();
}
