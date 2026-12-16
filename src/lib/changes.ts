import { composeBrief } from "./compose";
import { PROJECT_MAPS } from "./decisions";
import type { CategoryId, ProjectType, ReviewItem } from "./types";

/**
 * Brief history: what changed in the brief, when and why. Worked out by comparing
 * the brief before and after each change to the review, so nothing has to remember
 * to log itself. Hand edits to a brief line's wording aren't logged (they're the
 * freelancer's own words, and would log every keystroke).
 */

export interface BriefChange {
  at: number;
  /** null for a change to the whole brief, such as the project type. */
  category: CategoryId | null;
  label: string;
  from: string;
  to: string;
  via: "reply" | "you" | "type";
}

export const MAX_CHANGES = 100;
const MERGE_WINDOW = 3 * 60 * 1000;

interface Snapshot {
  items: ReviewItem[];
  type: ProjectType;
}

/** Changes between two states of a review. */
export function diffBrief(before: Snapshot, after: Snapshot, at = Date.now()): BriefChange[] {
  if (before.type !== after.type) {
    return [
      {
        at,
        category: null,
        label: "Project type",
        from: PROJECT_MAPS[before.type].label,
        to: PROJECT_MAPS[after.type].label,
        via: "type",
      },
    ];
  }
  const old = new Map(composeBrief(before.items, before.type).map((f) => [f.category, f]));
  const out: BriefChange[] = [];
  const beforeIds = new Set(before.items.map((i) => i.id));
  for (const f of composeBrief(after.items, after.type)) {
    const prev = old.get(f.category);
    if (!prev || prev.value === f.value) continue;
    const fresh = after.items.filter((i) => i.category === f.category && !beforeIds.has(i.id));
    const via = fresh.some((i) => i.source === "reply") ? "reply" : "you";
    out.push({ at, category: f.category, label: f.label, from: prev.value, to: f.value, via });
  }
  return out;
}

/** Adds changes to the log, folding quick successive edits to the same line into one. */
export function appendChanges(log: BriefChange[] = [], changes: BriefChange[]): BriefChange[] {
  if (!changes.length) return log;
  const next = [...log];
  for (const c of changes) {
    const last = next[next.length - 1];
    if (last && last.category === c.category && last.via === c.via && c.via !== "reply" && c.at - last.at < MERGE_WINDOW) {
      next[next.length - 1] = { ...c, from: last.from };
      if (next[next.length - 1].from === c.to) next.pop();
      continue;
    }
    next.push(c);
  }
  return next.slice(-MAX_CHANGES);
}
