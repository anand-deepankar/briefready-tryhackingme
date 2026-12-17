import {
  composeBrief,
  composeChecklist,
  composeQuestions,
  type BriefField,
  type ChecklistEntry,
  type ClientQuestion,
} from "./compose";
import { PROJECT_MAPS } from "./decisions";
import { maskContacts } from "./privacy";
import { appendChanges, diffBrief, type BriefChange } from "./changes";
import type { Quote } from "./quote";
import { acceptIntoItems, freshProposals, type ClientReply, type Proposal } from "./reply";
import { applyCoverage } from "./verify";
import type { AnalysisResult, CategoryId, Lang, ProjectType, ReviewItem } from "./types";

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
  /** The project type chosen by the user; otherwise the detected one is used. */
  projectType?: ProjectType | null;
  /** The language chosen for client questions; otherwise the client's own language is used. */
  questionLang?: Lang | null;
  /** Replies received from the client (personal details hidden). */
  replies?: ClientReply[];
  /** Changes proposed from replies, waiting for the owner's decision. */
  pendingProposals?: Proposal[];
  /** Keys of proposals already accepted or rejected, so they don't come back. */
  handledProposals?: string[];
  /** The private answer link sent to the client, if any. Its keys stay in this browser only. */
  replyLink?: ReplyLinkRef | null;
  /** The freelancer's quote, built from the confirmed scope. Private to whoever is editing. */
  quote?: Quote | null;
  /** What changed in the brief, when and why. */
  changes?: BriefChange[];
}

/** Adds what changed in the brief between two states of a session to its history. */
export function recordChanges(prev: Session, next: Session, at = Date.now()): Session {
  if (prev.items === next.items && typeOf(prev) === typeOf(next)) return next;
  const changes = diffBrief({ items: prev.items, type: typeOf(prev) }, { items: next.items, type: typeOf(next) }, at);
  return changes.length ? { ...next, changes: appendChanges(next.changes, changes) } : next;
}

export interface ReplyLinkRef {
  id: string;
  createdAt: number;
  questions: number;
}

const MAX_REPLIES = 12;
const MAX_PENDING = 60;
const MAX_HANDLED = 300;

/** Records a reply and queues the changes it proposes (minus any already handled or already true). */
export function withReply(s: Session, reply: ClientReply, proposals: Proposal[]): { session: Session; added: number } {
  const pending = s.pendingProposals ?? [];
  const fresh = freshProposals(proposals, s.items, pending, s.handledProposals ?? []);
  const replies = s.replies ?? [];
  // The answer link keeps one record, updated to the latest answers.
  const nextReplies = fresh.length ? [...replies.filter((r) => r.id !== reply.id), reply].slice(-MAX_REPLIES) : replies;
  return {
    session: { ...s, replies: nextReplies, pendingProposals: [...pending, ...fresh].slice(-MAX_PENDING) },
    added: fresh.length,
  };
}

const handle = (s: Session, keys: string[]) => ({
  pendingProposals: (s.pendingProposals ?? []).filter((p) => !keys.includes(p.key)),
  handledProposals: [...(s.handledProposals ?? []), ...keys].slice(-MAX_HANDLED),
});

/** Accepts proposals: the review (and so the brief, checklist, questions, progress and sketch) updates. */
export function acceptProposals(s: Session, keys: string[]): Session {
  let items = s.items;
  for (const p of s.pendingProposals ?? []) if (keys.includes(p.key)) items = acceptIntoItems(items, p, typeOf(s));
  return { ...s, items, ...handle(s, keys) };
}

/** Rejects proposals: nothing in the review changes. */
export function rejectProposals(s: Session, keys: string[]): Session {
  return { ...s, ...handle(s, keys) };
}

/** The project type in effect: the user's choice, else what was detected, else website. */
export function typeOf(s: Pick<Session, "projectType" | "result">): ProjectType {
  return s.projectType ?? s.result.projectType ?? "website";
}

/** Switches the project type: Missing points are re-checked against the new type's decisions. */
export function withProjectType(s: Session, type: ProjectType): Session {
  return { ...s, projectType: type, items: applyCoverage(s.items, type) };
}

/** The language client questions are written in. */
export function langOf(s: Pick<Session, "questionLang" | "result">): Lang {
  return s.questionLang ?? s.result.language ?? "en";
}

export function newSession(result: AnalysisResult): Session {
  return {
    result,
    items: result.items,
    briefEdits: {},
    checklist: { edits: {}, done: {}, removed: [], custom: [] },
    questions: { edits: {}, removed: [], custom: [], order: null },
    progress: { dueAt: null },
    projectType: null,
    questionLang: null,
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
  if (/landing page/.test(d)) return "landing page";
  if (/menu card/.test(d)) return "menu card design";
  if (/logo/.test(d)) return "logo";
  if (!d) return "project";
  return PROJECT_MAPS[typeOf(s)].noun;
}

export interface BriefRow extends BriefField {
  edited: boolean;
}

export function deriveBrief(s: Session): BriefRow[] {
  return composeBrief(s.items, typeOf(s)).map((f) => {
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
  const rows = [...composeChecklist(s.items, typeOf(s)), ...s.checklist.custom]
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
  /** English version for the freelancer when the questions are in another language. */
  english: string | null;
  category: CategoryId | null;
  kind: ClientQuestion["kind"] | "custom";
  edited: boolean;
}

export function deriveQuestions(s: Session): QuestionRow[] {
  const removed = new Set(s.questions.removed);
  const lang = langOf(s);
  const base: QuestionRow[] = composeQuestions(s.items, typeOf(s), lang).map((q) => ({
    id: q.id,
    text: q.text,
    english: lang === "en" ? null : q.english,
    category: q.category,
    kind: q.kind,
    edited: false,
  }));
  const custom: QuestionRow[] = s.questions.custom.map((c) => ({
    id: c.id,
    text: c.text,
    english: null,
    category: null,
    kind: "custom",
    edited: false,
  }));
  let rows = [...base, ...custom]
    .filter((q) => !removed.has(q.id))
    .map((q) => {
      const edit = s.questions.edits[q.id];
      return edit === undefined ? q : { ...q, text: edit, english: null, edited: true };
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
  /** True when that entry was saved in the demo (so the demo owner may change it). */
  entryDemo?: boolean;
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
    if (!parsed || typeof parsed !== "object") return null;
    const s = parsed.session;
    // A damaged or very old saved review is dropped rather than crashing the page.
    if (s && (!Array.isArray(s.items) || typeof s.result?.request !== "string" || !s.checklist || !s.questions)) {
      return { ...parsed, session: null };
    }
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
