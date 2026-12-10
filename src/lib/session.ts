import {
  composeBrief,
  composeChecklist,
  composeQuestions,
  type BriefField,
  type ChecklistEntry,
  type ClientQuestion,
} from "./compose";
import { maskContacts } from "./privacy";
import type { AnalysisResult, CategoryId, ReviewItem } from "./types";

/** Everything the user has done to one analysis. Saved in this browser only. */
export interface Session {
  result: AnalysisResult;
  items: ReviewItem[];
  briefEdits: Partial<Record<CategoryId, string>>;
  checklist: {
    edits: Record<string, string>;
    done: Record<string, boolean>;
    removed: string[];
    custom: ChecklistEntry[];
  };
  questions: {
    edits: Record<string, string>;
    removed: string[];
    custom: { id: string; text: string }[];
    order: string[] | null;
  };
  /** Delivery tracking, set by whoever owns the work (optional in older saved sessions). */
  progress?: { dueAt: number | null };
}

export function newSession(result: AnalysisResult): Session {
  return {
    result,
    items: result.items,
    briefEdits: {},
    checklist: { edits: {}, done: {}, removed: [], custom: [] },
    questions: { edits: {}, removed: [], custom: [], order: null },
    progress: { dueAt: null },
  };
}

export interface ProgressInfo {
  done: number;
  total: number;
  percent: number;
  dueAt: number | null;
}

/** Progress = ticked checklist checkpoints out of all checkpoints. */
export function progressOf(s: Session): ProgressInfo {
  const rows = deriveChecklist(s);
  const done = rows.filter((r) => r.done).length;
  const total = rows.length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0, dueAt: s.progress?.dueAt ?? null };
}

/** “3 days 4 hours”, “5 hours 12 minutes”, “18 minutes”. Null once the time has passed. */
export function timeLeft(dueAt: number, now: number): string | null {
  const ms = dueAt - now;
  if (ms <= 0) return null;
  const mins = Math.ceil(ms / 60000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const minutes = mins % 60;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (days > 0) return hours ? `${part(days, "day")} ${part(hours, "hour")}` : part(days, "day");
  if (hours > 0) return minutes ? `${part(hours, "hour")} ${part(minutes, "minute")}` : part(hours, "hour");
  return mins <= 1 ? "under a minute" : part(minutes, "minute");
}

/** The thing being delivered, in the client’s terms, for the countdown message. */
export function deliverableNoun(s: Session): string {
  const d = s.items.find((i) => i.category === "deliverable" && i.label === "confirmed")?.statement.toLowerCase() ?? "";
  if (/online store|e-?commerce|shop|store/.test(d)) return "online store";
  if (/landing page/.test(d)) return "landing page";
  if (/mobile app|\bapp\b/.test(d)) return "app";
  if (/logo/.test(d)) return "logo";
  if (/menu card/.test(d)) return "menu card design";
  if (/website|site/.test(d)) return "website";
  return "project";
}

export interface BriefRow extends BriefField {
  edited: boolean;
}

export function deriveBrief(s: Session): BriefRow[] {
  return composeBrief(s.items).map((f) => {
    const edit = s.briefEdits[f.category];
    return edit === undefined ? { ...f, edited: false } : { ...f, value: edit, edited: true };
  });
}

export interface ChecklistRow extends ChecklistEntry {
  done: boolean;
  edited: boolean;
  custom: boolean;
}

export function deriveChecklist(s: Session): ChecklistRow[] {
  const removed = new Set(s.checklist.removed);
  const rows = [...composeChecklist(s.items), ...s.checklist.custom]
    .filter((e) => !removed.has(e.id))
    .map((e) => ({
      ...e,
      text: s.checklist.edits[e.id] ?? e.text,
      done: Boolean(s.checklist.done[e.id]),
      edited: s.checklist.edits[e.id] !== undefined,
      custom: s.checklist.custom.some((c) => c.id === e.id),
    }));
  return rows;
}

export interface QuestionRow {
  id: string;
  text: string;
  category: CategoryId | null;
  kind: ClientQuestion["kind"] | "custom";
  edited: boolean;
}

export function deriveQuestions(s: Session): QuestionRow[] {
  const removed = new Set(s.questions.removed);
  const base: QuestionRow[] = composeQuestions(s.items).map((q) => ({
    id: q.id,
    text: q.text,
    category: q.category,
    kind: q.kind,
    edited: false,
  }));
  const custom: QuestionRow[] = s.questions.custom.map((c) => ({
    id: c.id,
    text: c.text,
    category: null,
    kind: "custom",
    edited: false,
  }));
  let rows = [...base, ...custom]
    .filter((q) => !removed.has(q.id))
    .map((q) => {
      const edit = s.questions.edits[q.id];
      return edit === undefined ? q : { ...q, text: edit, edited: true };
    });
  if (s.questions.order) {
    const pos = new Map(s.questions.order.map((id, i) => [id, i]));
    rows = [...rows].sort((a, b) => (pos.get(a.id) ?? 1e6) - (pos.get(b.id) ?? 1e6));
  }
  return rows;
}

const STORAGE_KEY = "briefready:v1";

export interface LocalState {
  session: Session | null;
  draft: string;
  /** The shared-history entry this session belongs to, if any. */
  entryId?: string | null;
  readOnly?: boolean;
  /** True when the session was opened from the shared history (not reviewed here). */
  fromHistory?: boolean;
}

export function saveLocal(value: LocalState): void {
  try {
    // Personal details are hidden before anything is written to this browser's storage.
    const safe = { ...value, draft: maskContacts(value.draft).text };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Storage can be full or blocked; the app still works without it.
  }
}

export function loadLocal(): LocalState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalState;
    if (parsed.session && !Array.isArray(parsed.session.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearLocal(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
