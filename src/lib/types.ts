/**
 * Every decision BriefReady knows about. The first 12 apply to most projects;
 * the rest belong to particular project types (see PROJECT_MAPS in decisions.ts).
 */
export const CATEGORY_IDS = [
  "deliverable",
  "size",
  "features",
  "content",
  "style",
  "platforms",
  "deadline",
  "budget",
  "responsibilities",
  "technical",
  "done",
  "after_launch",
  // Online stores
  "payments",
  "shipping",
  "returns",
  // Mobile apps
  "accounts",
  "admin",
  "app_store",
  // Branding and design
  "formats",
  "usage_rights",
] as const;

export type CategoryId = (typeof CATEGORY_IDS)[number];

export const PROJECT_TYPES = ["website", "store", "app", "design"] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

/** The language client-facing questions are written in. */
export const LANGS = ["en", "hinglish", "hi"] as const;
export type Lang = (typeof LANGS)[number];

/** Confirmed = stated concretely. Unclear = mentioned but vague. Missing = not mentioned at all. */
export type Label = "confirmed" | "unclear" | "missing";

/** Where an item came from: the AI (and verified), a deterministic rule, the user, or the client's reply. */
export type Source = "ai" | "rule" | "user" | "reply";

export interface ReviewItem {
  id: string;
  category: CategoryId;
  label: Label;
  /** Short neutral restatement of the point. */
  statement: string;
  /** Exact words from the request (or, for source "reply", from the client's reply). Null for missing items. */
  quote: string | null;
  /** Character offsets of the quote in the analysed request. Null for missing items and reply items. */
  span: [number, number] | null;
  /** Why the item has this label. */
  reason: string;
  /** Question to ask the client (empty for confirmed items). */
  question: string;
  source: Source;
  edited: boolean;
  /** For source "reply": which client reply the quote comes from. */
  replyId?: string;
}

export type Mode = "ai" | "rules";

export interface AnalysisResult {
  /** The text that was analysed (personal details masked). Spans refer to this text. */
  request: string;
  items: ReviewItem[];
  mode: Mode;
  model: string | null;
  /** Shown to the user when the AI could not be used. */
  notice: string | null;
  /** The project type detected from the request (older saved results don't have one). */
  projectType?: ProjectType;
  /** The language the client wrote in (older saved results don't have one). */
  language?: Lang;
  stats: {
    /** AI items dropped because their quote was not found in the request. */
    droppedQuotes: number;
    /** Personal details hidden before analysis (contacts, ID and bank numbers, passwords, labelled names and addresses). */
    maskedContacts: number;
    ms: number;
    /** True when this is a stored AI result for a built-in example, reused instead of calling the AI again. */
    cached?: boolean;
  };
}
