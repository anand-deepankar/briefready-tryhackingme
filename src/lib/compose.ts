import { CATEGORY_ORDER, DECISIONS, DECISION_BY_ID, unclearQuestionFor } from "./decisions";
import type { CategoryId, ReviewItem } from "./types";

export const TBC = "To be confirmed";

// ---------------------------------------------------------------------------
// Brief: one field per decision, built from Confirmed items only
// ---------------------------------------------------------------------------

export type FieldStatus = "confirmed" | "partial" | "tbc";

export interface BriefField {
  category: CategoryId;
  label: string;
  value: string;
  status: FieldStatus;
}

export function composeBrief(items: ReviewItem[]): BriefField[] {
  return DECISIONS.map((d) => {
    const mine = items.filter((it) => it.category === d.id);
    const confirmed = mine.filter((it) => it.label === "confirmed");
    const unclear = mine.filter((it) => it.label === "unclear");
    const unclearNote = unclear.length
      ? `${TBC} (client said: ${unclear.map((u) => `“${u.quote ?? u.statement}”`).join(", ")})`
      : "";
    if (confirmed.length) {
      const value = confirmed.map((c) => c.statement).join("; ");
      return {
        category: d.id,
        label: d.label,
        value: unclear.length ? `${value}. ${unclearNote}` : value,
        status: unclear.length ? "partial" : "confirmed",
      };
    }
    return { category: d.id, label: d.label, value: unclear.length ? unclearNote : TBC, status: "tbc" };
  });
}

// ---------------------------------------------------------------------------
// Checklist: what to deliver (confirmed) and what to confirm (open decisions)
// ---------------------------------------------------------------------------

export interface ChecklistEntry {
  id: string;
  kind: "deliver" | "confirm";
  text: string;
}

const DELIVER_CATEGORIES: CategoryId[] = [
  "deliverable",
  "size",
  "features",
  "content",
  "platforms",
  "technical",
  "done",
  "after_launch",
];

export function composeChecklist(items: ReviewItem[]): ChecklistEntry[] {
  const deliver = items
    .filter((it) => it.label === "confirmed" && DELIVER_CATEGORIES.includes(it.category))
    .sort((a, b) => CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category])
    .map((it) => ({ id: `d-${it.id}`, kind: "deliver" as const, text: it.statement }));
  const open = openCategories(items).map((c) => ({
    id: `c-${c}`,
    kind: "confirm" as const,
    text: `Confirm ${DECISION_BY_ID[c].label.toLowerCase()} with the client`,
  }));
  return [...deliver, ...open];
}

/** Decisions with no Confirmed item, in priority order. */
export function openCategories(items: ReviewItem[]): CategoryId[] {
  return DECISIONS.filter((d) => !items.some((it) => it.category === d.id && it.label === "confirmed"))
    .sort((a, b) => a.tier - b.tier || CATEGORY_ORDER[a.id] - CATEGORY_ORDER[b.id])
    .map((d) => d.id);
}

// ---------------------------------------------------------------------------
// Questions: one per open decision, ranked by impact
// ---------------------------------------------------------------------------

export interface ClientQuestion {
  id: string;
  category: CategoryId;
  text: string;
  kind: "unclear" | "missing";
  tier: 1 | 2 | 3;
}

export const VISIBLE_QUESTIONS = 7;

export function composeQuestions(items: ReviewItem[]): ClientQuestion[] {
  const out: ClientQuestion[] = [];
  for (const d of DECISIONS) {
    const mine = items.filter((it) => it.category === d.id);
    const unclear = mine.filter((it) => it.label === "unclear");
    const hasConfirmed = mine.some((it) => it.label === "confirmed");
    if (unclear.length) {
      const text =
        unclear.length === 1 && unclear[0].question
          ? unclear[0].question
          : unclearQuestionFor(
              d.id,
              unclear.map((u) => u.quote ?? u.statement),
            );
      out.push({ id: `q-${d.id}`, category: d.id, text, kind: "unclear", tier: d.tier });
    } else if (!hasConfirmed) {
      const missing = mine.find((it) => it.label === "missing");
      out.push({
        id: `q-${d.id}`,
        category: d.id,
        text: missing?.question || d.missingQuestion,
        kind: "missing",
        tier: d.tier,
      });
    }
  }
  return out.sort(
    (a, b) =>
      a.tier - b.tier ||
      (a.kind === b.kind ? 0 : a.kind === "unclear" ? -1 : 1) ||
      CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category],
  );
}

// ---------------------------------------------------------------------------
// Copy formats
// ---------------------------------------------------------------------------

export function briefAsText(fields: BriefField[], request: string): string {
  const lines = [
    "PROJECT BRIEF (draft: confirmed details only; review before sending)",
    "",
    ...fields.map((f) => `${f.label}: ${f.value}`),
    "",
    "Original request:",
    `"${request.trim()}"`,
  ];
  return lines.join("\n");
}

export function briefAsMarkdown(fields: BriefField[], request: string): string {
  const quoted = request
    .trim()
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");
  return [
    "# Project brief (draft)",
    "",
    "_Confirmed details only. Anything marked “To be confirmed” still needs the client’s answer._",
    "",
    "| Decision | Detail |",
    "|---|---|",
    ...fields.map((f) => `| ${f.label} | ${f.value.replace(/\|/g, "\\|")} |`),
    "",
    "## Original request",
    "",
    quoted,
  ].join("\n");
}

export function checklistAsText(entries: { text: string; kind: string; done?: boolean }[]): string {
  const deliver = entries.filter((e) => e.kind === "deliver");
  const confirm = entries.filter((e) => e.kind !== "deliver");
  const box = (e: { text: string; done?: boolean }) => `[${e.done ? "x" : " "}] ${e.text}`;
  return [
    "DELIVERABLES CHECKLIST",
    ...(deliver.length ? deliver.map(box) : ["(nothing confirmed yet)"]),
    "",
    "TO CONFIRM BEFORE STARTING",
    ...(confirm.length ? confirm.map(box) : ["(nothing open)"]),
  ].join("\n");
}

export function questionsAsEmail(questions: string[]): string {
  return [
    "Hi,",
    "",
    "Thanks for getting in touch about the project. Before I put together a quote and timeline, could you help me with a few details?",
    "",
    ...questions.map((q, i) => `${i + 1}. ${q}`),
    "",
    "Short answers are perfectly fine. Thanks!",
  ].join("\n");
}

export function questionsAsChat(questions: string[]): string {
  return [
    "Thanks! A few quick questions before I share a quote:",
    ...questions.map((q, i) => `${i + 1}. ${q}`),
  ].join("\n");
}
