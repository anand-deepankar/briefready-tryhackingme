import { analyseRequest, MAX_REQUEST_CHARS } from "@/lib/analyse";

export const maxDuration = 60;

// Best-effort abuse protection: 20 analyses per 10 minutes per IP address.
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 20;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > LIMIT;
}

/** Tells the page whether AI analysis is available, without revealing anything else. */
export async function GET() {
  return Response.json({ aiConfigured: Boolean(process.env.GROQ_API_KEY) });
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) {
    return Response.json(
      { error: "Too many requests. Please wait a few minutes and try again." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON with a “text” field." }, { status: 400 });
  }
  const text = typeof (body as { text?: unknown })?.text === "string" ? (body as { text: string }).text : "";
  if (!text.trim()) {
    return Response.json({ error: "Paste a project request first." }, { status: 400 });
  }
  if (text.length > MAX_REQUEST_CHARS) {
    return Response.json(
      { error: `That request is too long. The limit is ${MAX_REQUEST_CHARS.toLocaleString("en-IN")} characters.` },
      { status: 413 },
    );
  }

  // The request text is processed in memory only. It is never stored or logged.
  const result = await analyseRequest(text, { apiKey: process.env.GROQ_API_KEY });
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
