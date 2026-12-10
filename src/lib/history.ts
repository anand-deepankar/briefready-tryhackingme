import { progressOf, type ProgressInfo, type Session } from "./session";
import type { ReviewItem } from "./types";

/** A reviewed request in the shared history. */
export interface HistoryEntry {
  id: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  preview: string;
  counts: { confirmed: number; unclear: number; missing: number };
  editedByOwner: boolean;
  progress?: ProgressInfo;
  session: Session;
}

export type HistorySummary = Omit<HistoryEntry, "session">;

export type StorageMode = "shared" | "temporary";

export function countLabels(items: ReviewItem[]) {
  return {
    confirmed: items.filter((i) => i.label === "confirmed").length,
    unclear: items.filter((i) => i.label === "unclear").length,
    missing: items.filter((i) => i.label === "missing").length,
  };
}

/** A short title in the client's own terms, for the history list. */
export function titleFor(session: Session): string {
  const deliverable = session.items.find((i) => i.category === "deliverable" && i.label === "confirmed");
  const business = businessName(session.result.request);
  if (deliverable && business) return `${deliverable.statement} · ${business}`;
  if (deliverable) return deliverable.statement;
  const words = session.result.request.replace(/\s+/g, " ").trim().split(" ").slice(0, 7).join(" ");
  return words.length < session.result.request.trim().length ? `${words}…` : words;
}

/** The kind of business, only if the client named it (for example "for our bakery"). */
export function businessName(request: string): string | null {
  const patterns = [
    /\bfor (?:our|my|a|an|the) ([a-z][a-z&' -]{2,28}?)(?=[,.!?]| in | with | that | which | and |\s*$)/i,
    /\bwe(?:'re| are) (?:a|an) ([a-z][a-z&' -]{2,28}?)(?=[,.!?]| in | with | that | and |\s*$)/i,
    /\b(?:apne|mere|hamare) ([a-z][a-z -]{2,20}?) ke liye\b/i,
  ];
  for (const re of patterns) {
    const m = request.match(re);
    if (m) {
      const name = m[1].trim().replace(/\b(website|site|app|store|shop|page)\b.*$/i, "").trim();
      if (name.length >= 3) return name.charAt(0).toUpperCase() + name.slice(1);
    }
  }
  return null;
}

export function summarise(entry: HistoryEntry): HistorySummary {
  const { session, ...summary } = entry;
  void session;
  return summary;
}

export function buildEntry(id: string, session: Session, now: number, previous?: HistoryEntry): HistoryEntry {
  return {
    id,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    title: titleFor(session),
    preview: session.result.request.replace(/\s+/g, " ").trim().slice(0, 160),
    counts: countLabels(session.items),
    editedByOwner: Boolean(previous),
    progress: progressOf(session),
    session,
  };
}
