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
] as const;

export type CategoryId = (typeof CATEGORY_IDS)[number];

/** Confirmed = stated concretely. Unclear = mentioned but vague. Missing = not mentioned at all. */
export type Label = "confirmed" | "unclear" | "missing";

/** Where an item came from: the AI (and verified), a deterministic rule, or the user. */
export type Source = "ai" | "rule" | "user";

export interface ReviewItem {
  id: string;
  category: CategoryId;
  label: Label;
  /** Short neutral restatement of the point. */
  statement: string;
  /** Exact words from the request. Null for missing items. */
  quote: string | null;
  /** Character offsets of the quote in the analysed request. Null for missing items. */
  span: [number, number] | null;
  /** Why the item has this label. */
  reason: string;
  /** Question to ask the client (empty for confirmed items). */
  question: string;
  source: Source;
  edited: boolean;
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
