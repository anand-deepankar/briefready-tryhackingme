import { decisionFor, isRequired } from "./decisions";
import { openCategories } from "./compose";
import type { CategoryId, ProjectType, ReviewItem } from "./types";
import { newId } from "./verify";

/**
 * A quote built from the confirmed scope. BriefReady writes the lines; the
 * freelancer types every price. Nothing that wasn't confirmed becomes a line,
 * and open decisions are listed as not included until they're agreed.
 */

export interface QuoteLine {
  id: string;
  text: string;
  qty: number;
  /** Price per unit in rupees; null until the freelancer types one. */
  rate: number | null;
  /** The review point this line came from, so a refresh doesn't add it twice. */
  from: string | null;
}

export interface Quote {
  lines: QuoteLine[];
  gst: boolean;
  notes: string;
}

export const GST_RATE = 0.18;
export const MAX_QUOTE_LINES = 40;

/** Decisions whose confirmed points are work to price, in quote order. */
const BILLABLE: CategoryId[] = ["features", "payments", "accounts", "admin", "shipping", "app_store", "after_launch"];

const strip = (s: string) => s.replace(/^(?:size|pages|budget|deadline|delivery|publishing|mentions|files|rights)\s*:\s*/i, "").trim();

/** Lines for confirmed points that aren't in the quote yet. */
export function linesFromScope(items: ReviewItem[], type: ProjectType, existing: QuoteLine[] = []): QuoteLine[] {
  const have = new Set(existing.map((l) => l.from).filter(Boolean));
  const confirmed = items.filter((i) => i.label === "confirmed" && !have.has(i.id));
  const out: QuoteLine[] = [];
  const deliverable = confirmed.find((i) => i.category === "deliverable");
  if (deliverable) {
    const size = items.find((i) => i.category === "size" && i.label === "confirmed");
    const text = size ? `${deliverable.statement} (${strip(size.statement)})` : deliverable.statement;
    out.push({ id: newId("ql"), text, qty: 1, rate: null, from: deliverable.id });
  }
  for (const cat of BILLABLE) {
    for (const it of confirmed.filter((i) => i.category === cat)) {
      const label = decisionFor(cat, type).label;
      const text = cat === "features" ? strip(it.statement) : `${label}: ${strip(it.statement)}`;
      out.push({ id: newId("ql"), text, qty: 1, rate: null, from: it.id });
    }
  }
  return out;
}

export function draftQuote(items: ReviewItem[], type: ProjectType): Quote {
  return { lines: linesFromScope(items, type), gst: false, notes: "" };
}

export interface QuoteTotals {
  subtotal: number;
  gst: number;
  total: number;
  /** Lines with no price yet. */
  unpriced: number;
}

const lineAmount = (l: QuoteLine) => (l.rate === null ? 0 : Math.max(0, l.qty) * Math.max(0, l.rate));

export function totals(q: Quote): QuoteTotals {
  const subtotal = Math.round(q.lines.reduce((n, l) => n + lineAmount(l), 0));
  const gst = q.gst ? Math.round(subtotal * GST_RATE) : 0;
  return { subtotal, gst, total: subtotal + gst, unpriced: q.lines.filter((l) => l.text.trim() && l.rate === null).length };
}

export const amountOf = lineAmount;

export function inr(n: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}

const UNIT: Record<string, number> = { k: 1000, thousand: 1000, hazaar: 1000, hazar: 1000, lakh: 100000, lakhs: 100000, lac: 100000, lacs: 100000 };

/** The highest amount in the client's confirmed budget, in rupees, if one can be read. */
export function budgetCeiling(items: ReviewItem[]): { amount: number; text: string } | null {
  const b = items.find((i) => i.category === "budget" && i.label === "confirmed");
  if (!b) return null;
  const amounts = [...b.statement.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|hazaa?r|lakhs?|lacs?)?\b/gi)].map((m) => {
    const n = Number(m[1].replace(/,/g, ""));
    const unit = m[2] ? (UNIT[m[2].toLowerCase()] ?? 1) : 1;
    return n * unit;
  });
  const amount = Math.max(0, ...amounts.filter((n) => Number.isFinite(n)));
  return amount > 0 ? { amount, text: b.statement } : null;
}

export type BudgetCheck = { state: "none" } | { state: "within" | "over"; budget: number; difference: number; text: string };

export function budgetCheck(items: ReviewItem[], total: number): BudgetCheck {
  const b = budgetCeiling(items);
  if (!b || total <= 0) return { state: "none" };
  return total > b.amount
    ? { state: "over", budget: b.amount, difference: total - b.amount, text: b.text }
    : { state: "within", budget: b.amount, difference: b.amount - total, text: b.text };
}

/** Open decisions, named as the quote's exclusions until they're agreed. */
export function notIncluded(items: ReviewItem[], type: ProjectType): string[] {
  return openCategories(items, type)
    .filter((c) => isRequired(c, type) && c !== "budget")
    .map((c) => decisionFor(c, type).label);
}

export function quoteAsText(q: Quote, title: string, items: ReviewItem[], type: ProjectType): string {
  const t = totals(q);
  const lines = q.lines
    .filter((l) => l.text.trim())
    .map((l, i) => {
      const qty = l.qty !== 1 ? ` × ${l.qty}` : "";
      return `${i + 1}. ${l.text.trim()}${qty}: ${l.rate === null ? "price to follow" : inr(lineAmount(l))}`;
    });
  const out = [`Quote: ${title}`, "", ...lines, "", `Subtotal: ${inr(t.subtotal)}`];
  if (q.gst) out.push(`GST (18%): ${inr(t.gst)}`);
  out.push(`Total: ${inr(t.total)}`);
  const excluded = notIncluded(items, type);
  if (excluded.length) out.push("", `Not included until agreed: ${excluded.join(", ")}.`);
  if (q.notes.trim()) out.push("", q.notes.trim());
  return out.join("\n");
}
