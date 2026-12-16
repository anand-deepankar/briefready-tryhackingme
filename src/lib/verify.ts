import { categoryRank, decisionFor, detectProjectType, missingQuestionFor, PROJECT_MAPS, unclearQuestionFor } from "./decisions";
import type { RuleFinding } from "./rules";
import type { CategoryId, ProjectType, ReviewItem } from "./types";
import { findVagueTerms } from "./vague";

/** An item as the AI returned it, before verification. */
export interface RawAiItem {
  category: CategoryId;
  label: "confirmed" | "unclear";
  statement: string;
  quote: string;
  reason: string;
  question: string;
}

let counter = 0;
export function newId(prefix = "i"): string {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}`;
}

// Devanagari letters with a nukta written as one character, mapped to the base letter.
const NUKTA_LETTERS: Record<string, string> = {
  "\u0958": "\u0915", "\u0959": "\u0916", "\u095A": "\u0917", "\u095B": "\u091C",
  "\u095C": "\u0921", "\u095D": "\u0922", "\u095E": "\u092B", "\u095F": "\u092F",
};

/** One character, normalised; "" means skip it (so a dropped nukta or joiner still matches). */
function normaliseChar(c: string): string {
  if (/[‘’‚‛′]/.test(c)) return "'";
  if (/[“”„‟″]/.test(c)) return '"';
  if (/[‐-―−]/.test(c)) return "-";
  if (c === "\u093C" || c === "\u200C" || c === "\u200D") return ""; // nukta, zero-width (non-)joiner
  if (c === "\u0901") return "\u0902"; // chandrabindu ≈ anusvara
  if (c === "\u0964") return "."; // danda
  if (NUKTA_LETTERS[c]) return NUKTA_LETTERS[c];
  return c.toLowerCase();
}

/** Lower-cases, straightens quotes and dashes, and collapses whitespace, keeping a map back to the original. */
function normaliseWithMap(text: string): { norm: string; map: number[] } {
  let norm = "";
  const map: number[] = [];
  let lastWasSpace = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      if (lastWasSpace || norm.length === 0) continue;
      norm += " ";
      map.push(i);
      lastWasSpace = true;
      continue;
    }
    const n = normaliseChar(ch);
    if (!n) continue;
    lastWasSpace = false;
    norm += n;
    map.push(i);
  }
  return { norm, map };
}

/**
 * Finds where a quote appears in the request. Returns null if it doesn't appear,
 * which is how an invented or paraphrased "quote" is caught.
 */
export function locateQuote(text: string, quote: string): [number, number] | null {
  const q = quote.trim().replace(/^["'“”‘’]+|["'“”‘’.,;:!?।]+$/g, "").trim();
  if (q.length < 2) return null;
  const exact = text.indexOf(q);
  if (exact >= 0) return [exact, exact + q.length];
  const lower = text.toLowerCase().indexOf(q.toLowerCase());
  if (lower >= 0) return [lower, lower + q.length];
  const t = normaliseWithMap(text);
  const nq = normaliseWithMap(q).norm.trim();
  if (!nq) return null;
  const at = t.norm.indexOf(nq);
  if (at < 0) return null;
  const start = t.map[at];
  const end = t.map[at + nq.length - 1] + 1;
  return [start, end];
}

function overlaps(a: [number, number] | null, b: [number, number] | null): boolean {
  return !!a && !!b && a[0] < b[1] && b[0] < a[1];
}

function covers(outer: [number, number] | null, inner: [number, number]): boolean {
  return !!outer && outer[0] <= inner[0] && inner[1] <= outer[1];
}

export interface VerifyOutput {
  items: ReviewItem[];
  droppedQuotes: number;
  projectType: ProjectType;
}

// Words that show a quote is about a decision. Used only to settle a quote the
// model attached to several unrelated decisions.
const RELEVANT: Record<CategoryId, RegExp> = {
  deliverable: /website|site|app|store|shop|logo|design|page|portal|brochure|card|dashboard|वेबसाइट|ऐप|लोगो|स्टोर/i,
  size: /\d|pages?|screens?|products?|items?|sections?|concepts?|one-page|single page|pieces|पेज|स्क्रीन/i,
  features: /book|order|form|login|search|blog|menu|gallery|portal|upload|cart|remind|notif|chat|map|review|testimonial|track/i,
  content: /photo|image|picture|text|copy|content|logo|video|description|price list|catalog|फोटो|फ़ोटो|कंटेंट/i,
  style: /look|style|design|colou?r|modern|simple|premium|clean|minimal|elegant|theme|font|brand|calm|fun|sa\b|लुक|डिज़ाइन/i,
  platforms: /mobile|phone|desktop|tablet|android|ios|iphone|browser|device|मोबाइल/i,
  deadline: /date|\bby\b|before|till|until|launch|live|ready|week|month|\bday|friday|monday|tuesday|wednesday|thursday|saturday|sunday|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|deadline|asap|quick|soon|jaldi|tak|mahine|hafte|तक|जल्दी|महीने|हफ्ते/i,
  budget: /budget|₹|\brs\b|inr|\$|lakh|\d\s?k\b|hazaa?r|cost|price|spend|cheap|afford|बजट|हज़ार|हजार|लाख|रुपये/i,
  responsibilities: /approv|review|sign.?off|manager|team|owner|responsib|मंज़ूरी/i,
  technical: /domain|hosting|server|database|integrat|connect|api|shopify|wordpress|woocommerce|system|software|secure|fast|seo|\.in\b|\.com\b/i,
  done: /done|finish|complete|revision|round|sign.?off|accept|test/i,
  after_launch: /after launch|maintenance|support|update|training|bug/i,
  payments: /pay|upi|razorpay|card|cash on delivery|\bcod\b|gateway|checkout|stripe|paytm|पेमेंट|भुगतान/i,
  shipping: /deliver|shipping|courier|\bkm\b|pin ?code|across india|dispatch|डिलीवरी/i,
  returns: /return|refund|exchange|cancel/i,
  accounts: /log ?in|sign ?up|account|otp|member|register|लॉगिन/i,
  admin: /admin|dashboard|manage|cms|panel|backend/i,
  app_store: /play store|app store|google play|publish|developer account/i,
  formats: /png|svg|pdf|jpe?g|\.ai\b|vector|print|source file|format/i,
  usage_rights: /rights?|ownership|\bown\b|copyright|trademark|licen[cs]e|usage|commercial/i,
};

/**
 * The model sometimes attaches one phrase to several unrelated decisions (for
 * example "We need it by Friday" as content, approvals and after-launch). When a
 * quote is used for more than one decision, keep it only where it's relevant.
 */
export function dropMisfiled<T extends { category: CategoryId; quote: string | null }>(items: T[]): T[] {
  const byQuote = new Map<string, T[]>();
  for (const it of items) {
    if (!it.quote) continue;
    const key = it.quote.toLowerCase().replace(/\s+/g, " ").trim();
    byQuote.set(key, [...(byQuote.get(key) ?? []), it]);
  }
  const drop = new Set<T>();
  for (const group of byQuote.values()) {
    const cats = new Set(group.map((g) => g.category));
    if (cats.size < 2) continue;
    const relevant = group.filter((g) => RELEVANT[g.category].test(g.quote ?? ""));
    const keep = relevant.length ? relevant : [group[0]];
    for (const g of group) if (!keep.includes(g)) drop.add(g);
  }
  return items.filter((i) => !drop.has(i));
}

/**
 * Turns AI output and rule findings into checked review items:
 * 1. every AI quote must be found in the request, or the item is dropped;
 *    a quote attached to unrelated decisions is kept only where it belongs;
 * 2. rule findings fill in what the AI didn't cover;
 * 3. vague terms become Unclear (and downgrade a Confirmed item of the same category);
 * 4. every decision the project type must settle, with nothing behind it, becomes Missing.
 */
export function buildItems(
  text: string,
  aiItems: RawAiItem[],
  rules: RuleFinding[],
  typeOverride?: ProjectType,
): VerifyOutput {
  const items: ReviewItem[] = [];
  let droppedQuotes = 0;

  // 1. Verified AI items.
  for (const raw of dropMisfiled(aiItems)) {
    const span = locateQuote(text, raw.quote);
    if (!span) {
      droppedQuotes++;
      continue;
    }
    const quote = text.slice(span[0], span[1]);
    const duplicate = items.some(
      (it) => it.category === raw.category && it.span && it.span[0] === span[0] && it.span[1] === span[1],
    );
    if (duplicate) continue;
    items.push({
      id: newId(),
      category: raw.category,
      label: raw.label,
      statement: raw.statement.trim() || quote,
      quote,
      span,
      reason: raw.reason.trim() || (raw.label === "confirmed" ? "Stated in the request." : "Mentioned, but not specific."),
      question: raw.label === "unclear" ? raw.question.trim() : "",
      source: "ai",
      edited: false,
    });
  }

  // 2. Rule findings the AI didn't already cover (same category, overlapping words).
  for (const f of rules) {
    const span: [number, number] = [f.start, f.end];
    const covered = items.some((it) => it.category === f.category && overlaps(it.span, span));
    if (covered) continue;
    items.push({
      id: newId(),
      category: f.category,
      label: f.label,
      statement: f.statement,
      quote: text.slice(f.start, f.end),
      span,
      reason: f.reason,
      question: "",
      source: "rule",
      edited: false,
    });
  }

  // 3. Vague terms.
  for (const hit of findVagueTerms(text)) {
    const span: [number, number] = [hit.start, hit.end];
    const alreadyUnclear = items.some((it) => it.label === "unclear" && covers(it.span, span));
    if (alreadyUnclear) continue;
    const sameCategoryConfirmed = items.find(
      (it) => it.label === "confirmed" && it.category === hit.category && covers(it.span, span),
    );
    if (sameCategoryConfirmed) {
      sameCategoryConfirmed.label = "unclear";
      sameCategoryConfirmed.reason = `Uses the vague term “${hit.term}”. ${hit.why}`;
      sameCategoryConfirmed.question = "";
      continue;
    }
    items.push({
      id: newId(),
      category: hit.category,
      label: "unclear",
      statement: `Vague term: “${hit.term}”`,
      quote: hit.term,
      span,
      reason: hit.why,
      question: "",
      source: "rule",
      edited: false,
    });
  }

  const projectType = typeOverride ?? detectProjectType(items).type;

  // Questions for unclear items that don't have one yet.
  for (const it of items) {
    if (it.label === "unclear" && !it.question) {
      it.question = unclearQuestionFor(it.category, [it.quote ?? ""], projectType);
    }
  }

  // 4. Coverage of the decisions this kind of project needs.
  return { items: applyCoverage(items, projectType), droppedQuotes, projectType };
}

/**
 * Re-checks coverage for a project type: drops the automatic Missing points
 * the type doesn't need, and adds one for each required decision with nothing
 * behind it. Points the user wrote or edited are never touched.
 */
export function applyCoverage(items: ReviewItem[], type: ProjectType): ReviewItem[] {
  const kept = items.filter((it) => !(it.label === "missing" && it.source === "rule" && !it.edited));
  for (const id of PROJECT_MAPS[type].required) {
    if (kept.some((it) => it.category === id)) continue;
    kept.push({
      id: newId(),
      category: id,
      label: "missing",
      statement: decisionFor(id, type).label,
      quote: null,
      span: null,
      reason: "Not mentioned in the request.",
      question: missingQuestionFor(id, type),
      source: "rule",
      edited: false,
    });
  }
  return sortItems(kept, type);
}

const LABEL_ORDER = { confirmed: 0, unclear: 1, missing: 2 } as const;

export function sortItems(items: ReviewItem[], type: ProjectType = "website"): ReviewItem[] {
  return [...items].sort(
    (a, b) =>
      LABEL_ORDER[a.label] - LABEL_ORDER[b.label] ||
      (a.span?.[0] ?? Infinity) - (b.span?.[0] ?? Infinity) ||
      categoryRank(a.category, type) - categoryRank(b.category, type),
  );
}
