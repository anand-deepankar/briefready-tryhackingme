// ---------------------------------------------------------------------------
// Scoring for the labelled evaluation set (eval/labelled.json).
// Compares what BriefReady decided for each of the 12 decisions with a
// hand-written label, and reports the Round 1 quality measures.
// ---------------------------------------------------------------------------

import { CATEGORY_IDS, type CategoryId, type Label, type Lang, type ProjectType } from "./types";

export type Short = "C" | "U" | "M";
export interface LabelledRequest {
  id: string;
  text: string;
  labels: Partial<Record<CategoryId, Short>>;
  vague: string[];
  /** Expected project type and language (Round 3 set). */
  type?: ProjectType;
  language?: Lang;
}
export interface OutputItem {
  category: CategoryId;
  label: Label;
  quote: string | null;
}
export interface RunOutput {
  id: string;
  items: OutputItem[];
  /** The text the app actually analysed (personal details masked), to check quotes against. */
  analysedText: string;
  projectType?: ProjectType;
  language?: Lang;
}

/** One label per decision: Confirmed if any point is confirmed, else Unclear if any is, else Missing. */
export function decisionLabel(items: OutputItem[], category: CategoryId): Short {
  const mine = items.filter((i) => i.category === category);
  if (mine.some((i) => i.label === "confirmed")) return "C";
  if (mine.some((i) => i.label === "unclear")) return "U";
  return "M";
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const pct = (n: number, d: number) => (d === 0 ? null : Math.round((1000 * n) / d) / 10);

export interface Scores {
  requests: number;
  decisions: number;
  accuracy: number | null;
  confusion: Record<Short, Record<Short, number>>;
  missingRecall: number | null;
  missingPrecision: number | null;
  unclearRecall: number | null;
  confirmedPrecision: number | null;
  /** Decisions the client never mentioned that came out Confirmed: invented facts. Round 1 target: 0. */
  confirmedButMissing: number;
  /** Vague decisions that came out Confirmed. */
  confirmedButUnclear: number;
  vagueRecall: number | null;
  vagueMissed: string[];
  quotesNotInText: number;
  /** Share of requests whose project type / language was detected as labelled (null when not labelled). */
  typeAccuracy: number | null;
  languageAccuracy: number | null;
  typeMisses: string[];
  perRequest: Array<{ id: string; total: number; correct: number; wrong: Array<{ decision: CategoryId; expected: Short; got: Short }> }>;
}

export function score(labelled: LabelledRequest[], outputs: RunOutput[]): Scores {
  const confusion: Scores["confusion"] = {
    C: { C: 0, U: 0, M: 0 },
    U: { C: 0, U: 0, M: 0 },
    M: { C: 0, U: 0, M: 0 },
  };
  let vagueTotal = 0;
  let vagueFound = 0;
  let quotesNotInText = 0;
  const vagueMissed: string[] = [];
  const perRequest: Scores["perRequest"] = [];
  let typeTotal = 0;
  let typeRight = 0;
  let langTotal = 0;
  let langRight = 0;
  const typeMisses: string[] = [];

  for (const req of labelled) {
    const out = outputs.find((o) => o.id === req.id);
    if (!out) throw new Error(`No output for ${req.id}`);
    const wrong: Scores["perRequest"][number]["wrong"] = [];
    const cats = CATEGORY_IDS.filter((c) => req.labels[c] !== undefined);
    for (const cat of cats) {
      const expected = req.labels[cat] as Short;
      const got = decisionLabel(out.items, cat);
      confusion[expected][got]++;
      if (expected !== got) wrong.push({ decision: cat, expected, got });
    }
    perRequest.push({ id: req.id, total: cats.length, correct: cats.length - wrong.length, wrong });
    if (req.type) {
      typeTotal++;
      if (out.projectType === req.type) typeRight++;
      else typeMisses.push(`${req.id}: ${req.type}→${out.projectType ?? "none"}`);
    }
    if (req.language) {
      langTotal++;
      if (out.language === req.language) langRight++;
      else typeMisses.push(`${req.id}: language ${req.language}→${out.language ?? "none"}`);
    }

    // A vague phrase counts as caught if an Unclear point quotes it.
    const unclearQuotes = out.items.filter((i) => i.label === "unclear" && i.quote).map((i) => norm(i.quote!));
    for (const v of req.vague) {
      vagueTotal++;
      if (unclearQuotes.some((q) => q.includes(norm(v)))) vagueFound++;
      else vagueMissed.push(`${req.id}: “${v}”`);
    }
    for (const i of out.items) {
      if (i.quote && !norm(out.analysedText).includes(norm(i.quote))) quotesNotInText++;
    }
  }

  const col = (got: Short) => confusion.C[got] + confusion.U[got] + confusion.M[got];
  const row = (exp: Short) => confusion[exp].C + confusion[exp].U + confusion[exp].M;
  const correct = confusion.C.C + confusion.U.U + confusion.M.M;
  const decisions = labelled.reduce((n, r) => n + Object.keys(r.labels).length, 0);
  return {
    requests: labelled.length,
    decisions,
    accuracy: pct(correct, decisions),
    confusion,
    missingRecall: pct(confusion.M.M, row("M")),
    missingPrecision: pct(confusion.M.M, col("M")),
    unclearRecall: pct(confusion.U.U, row("U")),
    confirmedPrecision: pct(confusion.C.C, col("C")),
    confirmedButMissing: confusion.M.C,
    confirmedButUnclear: confusion.U.C,
    vagueRecall: pct(vagueFound, vagueTotal),
    vagueMissed,
    quotesNotInText,
    typeAccuracy: pct(typeRight, typeTotal),
    languageAccuracy: pct(langRight, langTotal),
    typeMisses,
    perRequest,
  };
}

/** A short text report for the terminal and the README. */
export function report(name: string, s: Scores): string {
  const f = (v: number | null) => (v === null ? "n/a" : `${v}%`);
  const lines = [
    `${name}: ${s.requests} requests, ${s.decisions} decisions`,
    `  Label accuracy (all three labels)         ${f(s.accuracy)}`,
    `  Missing decisions caught (recall)         ${f(s.missingRecall)}   target ≥ 85%`,
    `  Marked Missing that really were missing   ${f(s.missingPrecision)}`,
    `  Vague decisions marked Unclear (recall)   ${f(s.unclearRecall)}`,
    `  Confirmed that really were confirmed      ${f(s.confirmedPrecision)}`,
    `  Never-mentioned decisions marked Confirmed ${s.confirmedButMissing}   (each still quotes the client's real words; see per-request list)`,
    `  Vague decisions marked Confirmed          ${s.confirmedButUnclear}`,
    `  Vague phrases caught (Unclear point quotes them) ${f(s.vagueRecall)}   target ≥ 90%`,
    `  Quotes not found in the analysed text     ${s.quotesNotInText}   target 0`,
    `  Confusion (rows = label, columns = app):  C→ ${JSON.stringify(s.confusion.C)}  U→ ${JSON.stringify(s.confusion.U)}  M→ ${JSON.stringify(s.confusion.M)}`,
  ];
  if (s.typeAccuracy !== null) lines.push(`  Project type detected correctly            ${f(s.typeAccuracy)}`);
  if (s.languageAccuracy !== null) lines.push(`  Language detected correctly                ${f(s.languageAccuracy)}`);
  if (s.typeMisses.length) lines.push(`  Detection misses: ${s.typeMisses.join("; ")}`);
  if (s.vagueMissed.length) lines.push(`  Vague phrases missed: ${s.vagueMissed.join("; ")}`);
  return lines.join("\n");
}

export const toOutputItems = (items: Array<{ category: CategoryId; label: Label; quote: string | null }>): OutputItem[] =>
  items.map(({ category, label, quote }) => ({ category, label, quote }));
