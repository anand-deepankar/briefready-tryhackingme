import { z } from "zod";
import { maskContacts } from "@/lib/privacy";
import { createLink } from "@/lib/server/replies";
import { clientIp, limiter } from "@/lib/server/validate";
import { CATEGORY_IDS, LANGS } from "@/lib/types";

// Answer links people can make: 10 per 10 minutes per IP address.
const creates = limiter("reply-links", 10, 10 * 60 * 1000);

const Body = z.object({
  title: z.string().max(160),
  lang: z.enum(LANGS),
  questions: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        category: z.enum(CATEGORY_IDS).nullable(),
        text: z.string().min(1).max(800),
        english: z.string().max(800).nullable(),
      }),
    )
    .min(1)
    .max(20),
});

const hide = (s: string) => maskContacts(s.trim()).text;

/** Makes a private answer link for a set of questions. The review itself is not sent. */
export async function POST(request: Request) {
  if (await creates.hit(clientIp(request))) {
    return Response.json({ error: "Too many answer links in a short time. Wait a few minutes and try again." }, { status: 429 });
  }
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Add at least one question before making a link." }, { status: 400 });
  const { title, lang, questions } = parsed.data;
  const ids = new Set(questions.map((q) => q.id));
  if (ids.size !== questions.length) return Response.json({ error: "Each question needs its own id." }, { status: 400 });

  const { link, ownerKey, answerKey } = await createLink({
    title: hide(title) || "Your project",
    lang,
    questions: questions.map((q) => ({ ...q, text: hide(q.text), english: q.english ? hide(q.english) : null })),
  });
  return Response.json(
    { id: link.id, ownerKey, answerKey, createdAt: link.createdAt },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
