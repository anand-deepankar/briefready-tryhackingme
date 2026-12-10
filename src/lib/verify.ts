import { CATEGORY_ORDER, DECISIONS, unclearQuestionFor } from "./decisions";
import type { RuleFinding } from "./rules";
import type { CategoryId, ReviewItem } from "./types";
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

function normaliseChar(c: string): string {
  if (/[‘’‚‛′]/.test(c)) return "'";
  if (/[“”„‟″]/.test(c)) return '"';
  if (/[‐-―−]/.test(c)) return "-";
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
    lastWasSpace = false;
    norm += normaliseChar(ch);
    map.push(i);
  }
  return { norm, map };
}

/**
 * Finds where a quote appears in the request. Returns null if it doesn't appear,
 * which is how an invented or paraphrased "quote" is caught.
 */
export function locateQuote(text: string, quote: string): [number, number] | null {
  const q = quote.trim().replace(/^["'“”‘’]+|["'“”‘’.,;:!?]+$/g, "").trim();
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
}

/**
 * Turns AI output and rule findings into checked review items:
 * 1. every AI quote must be found in the request, or the item is dropped;
 * 2. rule findings fill in what the AI didn't cover;
 * 3. vague terms become Unclear (and downgrade a Confirmed item of the same category);
 * 4. any of the 12 decisions with nothing behind it becomes Missing.
 */
export function buildItems(text: string, aiItems: RawAiItem[], rules: RuleFinding[]): VerifyOutput {
  const items: ReviewItem[] = [];
  let droppedQuotes = 0;

  // 1. Verified AI items.
  for (const raw of aiItems) {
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

  // Questions for unclear items that don't have one yet.
  for (const it of items) {
    if (it.label === "unclear" && !it.question) {
      it.question = unclearQuestionFor(it.category, [it.quote ?? ""]);
    }
  }

  // 4. Coverage of the 12 decisions.
  for (const d of DECISIONS) {
    if (items.some((it) => it.category === d.id)) continue;
    items.push({
      id: newId(),
      category: d.id,
      label: "missing",
      statement: d.label,
      quote: null,
      span: null,
      reason: "Not mentioned in the request.",
      question: d.missingQuestion,
      source: "rule",
      edited: false,
    });
  }

  return { items: sortItems(items), droppedQuotes };
}

const LABEL_ORDER = { confirmed: 0, unclear: 1, missing: 2 } as const;

export function sortItems(items: ReviewItem[]): ReviewItem[] {
  return [...items].sort(
    (a, b) =>
      LABEL_ORDER[a.label] - LABEL_ORDER[b.label] ||
      (a.span?.[0] ?? Infinity) - (b.span?.[0] ?? Infinity) ||
      CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category],
  );
}
