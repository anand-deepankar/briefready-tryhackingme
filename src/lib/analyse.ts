import { detectLanguage } from "./language";
import { extractWithAi } from "./llm";
import { maskContacts, runRules } from "./rules";
import type { AnalysisResult } from "./types";
import { buildItems, type RawAiItem } from "./verify";

export { MAX_REQUEST_CHARS } from "./limits";

export interface AnalyseOptions {
  apiKey?: string;
  /** Inject a fake AI for tests. */
  ai?: (request: string) => Promise<{ items: RawAiItem[]; model: string }>;
  now?: Date;
  /** For a client's reply: the questions they were asked, so short answers can be understood. */
  asked?: string[];
}

/** The whole pipeline: mask → rules → AI → verify → coverage. */
export async function analyseRequest(input: string, opts: AnalyseOptions = {}): Promise<AnalysisResult> {
  const t0 = Date.now();
  const { text, count } = maskContacts(input.trim());
  const rules = runRules(text, opts.now);

  let aiItems: RawAiItem[] = [];
  let model: string | null = null;
  let notice: string | null = null;

  const ai = opts.ai ?? (opts.apiKey ? (r: string) => extractWithAi(r, opts.apiKey as string, undefined, undefined, opts.asked ?? []) : null);
  if (ai) {
    try {
      const out = await ai(text);
      aiItems = out.items;
      model = out.model;
    } catch {
      notice =
        "The AI service didn’t respond, so this review used built-in rules only. Confirmed points may be incomplete. Try again in a minute for a full review.";
    }
  } else {
    notice = "AI analysis isn’t set up on this server, so this review used built-in rules only.";
  }

  const { items, droppedQuotes, projectType } = buildItems(text, aiItems, rules);
  return {
    request: text,
    items,
    mode: model ? "ai" : "rules",
    model,
    notice,
    projectType,
    language: detectLanguage(text),
    stats: { droppedQuotes, maskedContacts: count, ms: Date.now() - t0 },
  };
}
