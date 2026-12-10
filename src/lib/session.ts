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
}

export function newSession(result: AnalysisResult): Session {
  return {
    result,
    items: result.items,
    briefEdits: {},
    checklist: { edits: {}, done: {}, removed: [], custom: [] },
    questions: { edits: {}, removed: [], custom: [], order: null },
  };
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
    // Contact details are hidden before anything is written to this browser's storage.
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
