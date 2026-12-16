import { z } from "zod";
import { maskContacts } from "@/lib/privacy";
import { MAX_ANSWER_CHARS, MAX_NOTE_CHARS } from "@/lib/reply";
import { isOwner } from "@/lib/server/owner";
import { deleteLink, getLink, roleFor, saveLink, view } from "@/lib/server/replies";
import { clientIp, limiter } from "@/lib/server/validate";

type Ctx = { params: Promise<{ id: string }> };

// Saving answers: 30 per 10 minutes per IP address.
const saves = limiter("reply-answers", 30, 10 * 60 * 1000);
const noStore = { "Cache-Control": "no-store" };

const notFound = () =>
  Response.json(
    { error: "This answer link isn’t valid any more. Ask the person who sent it for a new one." },
    { status: 404, headers: noStore },
  );

const keyOf = (request: Request) => request.headers.get("x-reply-key");

/** The client (answer key) or the creator (owner key) reads the questions and answers. */
export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params;
  const link = await getLink(id);
  if (!link) return notFound();
  const role = roleFor(link, keyOf(request)) ?? ((await isOwner()) ? "owner" : null);
  if (!role) return notFound();
  return Response.json({ link: view(link, role) }, { headers: noStore });
}

const Answers = z.object({
  answers: z.record(z.string().max(80), z.string().max(MAX_ANSWER_CHARS)),
  note: z.string().max(MAX_NOTE_CHARS).default(""),
  /** The version the client last saw, so two open tabs don't overwrite each other silently. */
  version: z.number().int().min(0).optional(),
});

/** The client sends or changes their answers. */
export async function PUT(request: Request, { params }: Ctx) {
  if (await saves.hit(clientIp(request))) {
    return Response.json({ error: "Too many saves in a short time. Wait a few minutes and try again." }, { status: 429 });
  }
  const { id } = await params;
  const link = await getLink(id);
  if (!link || roleFor(link, keyOf(request)) !== "client") return notFound();

  const parsed = Answers.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: `Each answer can be up to ${MAX_ANSWER_CHARS.toLocaleString("en-IN")} characters.` },
      { status: 400 },
    );
  }
  if (parsed.data.version !== undefined && parsed.data.version < link.version) {
    return Response.json(
      { error: "These answers were changed in another tab or device. Reload the page to see the latest, then send again.", link: view(link, "client") },
      { status: 409, headers: noStore },
    );
  }
  const known = new Set(link.questions.map((q) => q.id));
  const answers: Record<string, string> = {};
  for (const [qid, text] of Object.entries(parsed.data.answers)) {
    const clean = maskContacts(text.trim()).text;
    if (known.has(qid) && clean) answers[qid] = clean;
  }
  const note = maskContacts(parsed.data.note.trim()).text;
  if (!Object.keys(answers).length && !note) {
    return Response.json({ error: "Answer at least one question first." }, { status: 400 });
  }
  const now = Date.now();
  const next = { ...link, answers, note, updatedAt: now, answeredAt: now, version: link.version + 1 };
  await saveLink(next);
  return Response.json({ link: view(next, "client") }, { headers: noStore });
}

/** The creator deletes the link and the answers with it. */
export async function DELETE(request: Request, { params }: Ctx) {
  const { id } = await params;
  const link = await getLink(id);
  if (!link) return notFound();
  if (roleFor(link, keyOf(request)) !== "owner" && !(await isOwner())) return notFound();
  await deleteLink(id);
  return Response.json({ ok: true });
}
