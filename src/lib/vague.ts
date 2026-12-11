import type { CategoryId } from "./types";

interface VagueTerm {
  /** Regular-expression source, matched case-insensitively on word boundaries. */
  pattern: string;
  category: CategoryId;
  why: string;
}

const STYLE = "Describes a look or feel without examples, so two people will picture different things.";
const TIMING = "Not a date, so it could mean days or months.";
const QUANTITY = "Not a number, so the size of the job is unknown.";
const TECH = "A quality goal without a measurable requirement.";
const MONEY = "Not an amount, so it can't be priced against.";

/** Words and phrases that sound like requirements but don't settle anything. */
export const VAGUE_TERMS: VagueTerm[] = [
  // Style and quality
  ...[
    "modern",
    "sleek",
    "clean",
    "simple",
    "simple sa",
    "minimal",
    "minimalist",
    "professional",
    "attractive",
    "beautiful",
    "premium",
    "elegant",
    "fancy",
    "stylish",
    "trendy",
    "unique",
    "creative",
    "eye[- ]catching",
    "catchy",
    "good[- ]looking",
    "user[- ]friendly",
    "easy to use",
    "intuitive",
    "high[- ]quality",
    "world[- ]class",
    "accha",
    "achha",
    "acha",
    "badhiya",
    "fun",
    "funky",
    "quirky",
    "vibrant",
  ].map((p) => ({ pattern: p, category: "style" as const, why: STYLE })),
  // Timing
  ...[
    "quickly",
    "quick",
    "asap",
    "as soon as possible",
    "urgent",
    "urgently",
    "soon",
    "shortly",
    "at the earliest",
    "immediately",
    "in a few days",
    "in a few weeks",
    "whenever",
    "tight deadline",
    "jaldi se",
    "jaldi",
    "need it fast",
    "as fast as possible",
    "(?:before|by|till|until|for) (?:diwali|holi|eid|christmas|new year|navratri|pongal|onam|durga puja|ganesh chaturthi|the festive season|festive season|summer|winter)",
    "diwali|holi|eid|christmas|navratri|pongal|onam|festive season",
    "(?:by |before )?(?:the )?end of (?:the |this |next )?(?:month|week|year|quarter)",
    "month end",
    "next month",
    "this month",
    // A weekday without a date: which Friday?
    "(?:by|before|on|till|until|this|next|coming) (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend)",
    "next week",
    "this week",
    "agle hafte",
  ].map((p) => ({ pattern: p, category: "deadline" as const, why: TIMING })),
  // Size and quantity
  ...[
    "a few",
    "few",
    "several",
    "multiple",
    "many",
    "basic",
    "etc\\.?",
    "and so on",
    "and more",
    "all features",
  ].map((p) => ({ pattern: p, category: "size" as const, why: QUANTITY })),
  // Technical and performance
  ...[
    "fast",
    "scalable",
    "secure",
    "fast[- ]loading",
    "seo[- ]friendly",
    "optimi[sz]ed",
    "robust",
    "powerful",
    "smart",
    "ai[- ]powered",
    "latest technology",
    "cutting[- ]edge",
  ].map((p) => ({ pattern: p, category: "technical" as const, why: TECH })),
  // Budget
  ...[
    "cheap",
    "affordable",
    "low budget",
    "low[- ]cost",
    "reasonable",
    "budget[- ]friendly",
    "not too expensive",
    "competitive",
    "tight budget",
    "budget (?:is )?(?:thoda )?tight",
    "sasta",
    // "flexible" only when it's about money, not a "flexible layout"
    "(?:budget|price|pricing|cost|payment)s? (?:is |are )?(?:quite |very )?flexible",
    "flexible (?:budget|pricing|price|on (?:the )?(?:budget|price|cost))",
    "open budget",
    "(?:don['’]t|do not) want to spend (?:too )?much",
    "within (?:our|my) budget",
  ].map((p) => ({ pattern: p, category: "budget" as const, why: MONEY })),
];

export interface VagueHit {
  term: string;
  start: number;
  end: number;
  category: CategoryId;
  why: string;
}

const COMPILED = VAGUE_TERMS.map((t) => ({
  ...t,
  re: new RegExp(`(?<![\\p{L}\\p{N}])(?:${t.pattern})(?![\\p{L}\\p{N}])`, "giu"),
}));

/** Finds vague terms. Where matches overlap, the longest wins. */
export function findVagueTerms(text: string): VagueHit[] {
  const hits: VagueHit[] = [];
  for (const t of COMPILED) {
    t.re.lastIndex = 0;
    for (const m of text.matchAll(t.re)) {
      const start = m.index ?? 0;
      hits.push({ term: m[0], start, end: start + m[0].length, category: t.category, why: t.why });
    }
  }
  hits.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const kept: VagueHit[] = [];
  for (const h of hits) {
    const overlaps = kept.some((k) => h.start < k.end && k.start < h.end);
    if (!overlaps) kept.push(h);
  }
  return kept;
}
