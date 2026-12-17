import { createHash, randomUUID } from "node:crypto";
import { analyseRequest, MAX_REQUEST_CHARS } from "@/lib/analyse";
import { buildEntry } from "@/lib/history";
import { MAX_REPLY_CHARS } from "@/lib/reply";
import { SAMPLES } from "@/lib/samples";
import { newSession } from "@/lib/session";
import { mayEdit, signedInAs } from "@/lib/server/owner";
import { cacheExample, getCachedExample, getEntry, ID_PATTERN, pruneDemoEntries, saveEntry, storageMode } from "@/lib/server/store";
import { clientIp, limiter } from "@/lib/server/validate";

export const maxDuration = 60;

// Best-effort abuse protection: 30 analyses per 10 minutes per IP address.
const analyses = limiter("analyse", 30, 10 * 60 * 1000);

/** Tells the page whether AI analysis is available, without revealing anything else. */
export async function GET() {
  return Response.json({ aiConfigured: Boolean(process.env.GROQ_API_KEY) }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Analyse one request.
 * - save (default false, so sharing is always opt-in): add it to the shared history, with personal details already hidden.
 * - replaceId (owner only): re-analyse a saved request and replace it.
 * - kind "reply": check a client's reply the same way, with the questions they were asked ("asked"). Never saved.
 */
export async function POST(request: Request) {
  if (await analyses.hit(clientIp(request))) {
    return Response.json({ error: "Too many reviews in a short time. Wait a few minutes and try again." }, { status: 429 });
  }

  let body: { text?: unknown; save?: unknown; replaceId?: unknown; kind?: unknown; asked?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON with a “text” field." }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text : "";
  if (body.kind === "reply") {
    if (!text.trim()) return Response.json({ error: "Paste the client’s reply first." }, { status: 400 });
    if (text.length > MAX_REPLY_CHARS) {
      return Response.json(
        { error: `That reply is too long. The limit is ${MAX_REPLY_CHARS.toLocaleString("en-IN")} characters.` },
        { status: 413 },
      );
    }
    const asked = Array.isArray(body.asked)
      ? body.asked.filter((q): q is string => typeof q === "string").slice(0, 20).map((q) => q.slice(0, 800))
      : [];
    const result = await analyseRequest(text, { apiKey: process.env.GROQ_API_KEY, asked });
    return Response.json({ result }, { headers: { "Cache-Control": "no-store" } });
  }
  if (!text.trim()) {
    return Response.json({ error: "Paste a project request first." }, { status: 400 });
  }
  if (text.length > MAX_REQUEST_CHARS) {
    return Response.json(
      { error: `That request is too long. The limit is ${MAX_REQUEST_CHARS.toLocaleString("en-IN")} characters.` },
      { status: 413 },
    );
  }

  const replaceId = typeof body.replaceId === "string" ? body.replaceId : null;
  const role = await signedInAs();
  if (replaceId && (!ID_PATTERN.test(replaceId) || !mayEdit(role, await getEntry(replaceId)))) {
    return Response.json({ error: "Only the owner can change a saved request." }, { status: 403 });
  }

  // Built-in examples reuse a stored AI result (see store.ts); everything else goes to the AI.
  const sample = replaceId ? undefined : SAMPLES.find((x) => x.text === text);
  const exampleKey = sample && `${sample.id}:${createHash("sha256").update(sample.text).digest("hex").slice(0, 16)}`;
  const cached = exampleKey ? await getCachedExample(exampleKey) : null;
  let result;
  if (cached) {
    result = { ...cached, stats: { ...cached.stats, cached: true } };
  } else {
    result = await analyseRequest(text, { apiKey: process.env.GROQ_API_KEY });
    // Only a full AI result is worth keeping; a fallback would lock in the weaker answer.
    if (exampleKey && result.mode === "ai" && !result.notice) await cacheExample(exampleKey, result);
  }
  const session = newSession(result);

  let entryId: string | null = null;
  try {
    if (replaceId) {
      const previous = await getEntry(replaceId);
      if (previous) {
        await saveEntry(buildEntry(replaceId, session, Date.now(), previous));
        entryId = replaceId;
      }
    } else if (body.save === true) {
      const id = randomUUID().replace(/-/g, "").slice(0, 16);
      // Saved by the demo owner: marked as a demo request, which the demo may change later.
      await saveEntry(buildEntry(id, session, Date.now(), undefined, role === "demo"));
      if (role === "demo") await pruneDemoEntries();
      entryId = id;
    }
  } catch {
    // If the history store is down, the review still works; it just isn't saved.
    entryId = null;
  }

  return Response.json(
    { result, entryId, demo: Boolean(entryId && role === "demo"), storage: storageMode },
    { headers: { "Cache-Control": "no-store" } },
  );
}
