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
  /** Saved while signed in as the demo owner: the demo may change it; the real owner may too. */
  demo?: boolean;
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
/** What is being made, in two or three words, from the confirmed deliverable. */
function projectNoun(session: Session): string | null {
  const d = session.items.find((i) => i.category === "deliverable" && i.label === "confirmed");
  if (!d) return null;
  const t = `${d.statement} ${d.quote ?? ""}`.toLowerCase();
  if (/android/.test(t)) return "Android app";
  if (/\bios\b|iphone/.test(t)) return "iOS app";
  if (/online store|e-?commerce|shopify|woocommerce/.test(t)) return "Online store";
  if (/landing page/.test(t)) return "Landing page";
  if (/menu card/.test(t)) return "Menu card design";
  if (/logo/.test(t)) return "Logo";
  if (/mobile app|\bapp\b|application/.test(t)) return "App";
  if (/website|web site|\bsite\b/.test(t)) return "Website";
  return null;
}

/** "Website for Glow Studio", "Bakery website", or the deliverable as the AI put it. */
export function titleFor(session: Session): string {
  const noun = projectNoun(session);
  const business = businessOf(session.result.request);
  if (noun && business?.proper) return `${noun} for ${business.text}`;
  if (noun && business) return `${business.text} ${noun.charAt(0).toLowerCase()}${noun.slice(1)}`;
  if (noun) return noun;
  const deliverable = session.items.find((i) => i.category === "deliverable" && i.label === "confirmed");
  if (deliverable) return deliverable.statement.replace(/[.!]+$/, "");
  const words = session.result.request.replace(/\s+/g, " ").trim().split(" ").slice(0, 7).join(" ");
  return words.length < session.result.request.trim().length ? `${words}…` : words;
}

const NAME = String.raw`((?:[A-Z][\w&'’-]*)(?:\s+(?:[A-Z][\w&'’-]*|&|and|of)){0,3})`;
const NOT_BUSINESS = /^(?:Android|iOS|Instagram|WhatsApp|Google|Facebook|India|Play Store|App Store|Excel)$/;

/** The client's business: its name if they give one ("Glow Studio"), otherwise its kind ("bakery"). */
function businessOf(request: string): { text: string; proper: boolean } | null {
  const named = [
    new RegExp(String.raw`\b(?:I['’]m|I am|this is|it['’]s)\s+(?:\[name hidden\]|[A-Z][a-z]+)\s+from\s+` + NAME),
    new RegExp(String.raw`\b[Ww]e (?:run|own|are|have)\s+` + NAME),
    new RegExp(String.raw`\b(?:called|named)\s+` + NAME),
  ];
  for (const re of named) {
    const name = request.match(re)?.[1]?.replace(/\s+(?:&|and|of)$/, "").trim();
    if (name && name.length >= 3 && !NOT_BUSINESS.test(name)) return { text: name, proper: true };
  }
  const kinds = [
    /\bfor (?:our|my|a|an|the) ([a-z][a-z&' -]{2,28}?)(?=[,.!?]| in | with | that | which | and |\s*$)/i,
    /\bwe(?:'re| are) (?:a|an) ([a-z][a-z&' -]{2,28}?)(?=[,.!?]| in | with | that | and |\s*$)/i,
    /\b(?:apne|mere|hamare) ([a-z][a-z -]{2,20}?) ke liye\b/i,
    /\b(?:meri|mera|hamari|hamara) ([a-z][a-z -]{2,20}?) hai\b/i,
  ];
  for (const re of kinds) {
    const m = request.match(re);
    if (m) {
      const kind = m[1].trim().replace(/\b(website|site|app|store|shop|page)\b.*$/i, "").trim();
      if (kind.length >= 3) return { text: kind.charAt(0).toUpperCase() + kind.slice(1), proper: false };
    }
  }
  return null;
}

/** The business name or kind, only if the client gave one; used to label the sketch. */
export function businessName(request: string): string | null {
  return businessOf(request)?.text ?? null;
}

export function summarise(entry: HistoryEntry): HistorySummary {
  const { session, ...summary } = entry;
  void session;
  return summary;
}

export function buildEntry(id: string, session: Session, now: number, previous?: HistoryEntry, demo = false): HistoryEntry {
  return {
    ...((previous?.demo ?? demo) ? { demo: true } : {}),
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
