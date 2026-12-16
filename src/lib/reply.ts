import { decisionFor } from "./decisions";
import { maskContacts } from "./privacy";
import { runRules } from "./rules";
import type { AnalysisResult, CategoryId, ProjectType, ReviewItem } from "./types";
import { MAX_REPLY_CHARS } from "./limits";
import { findVagueTerms } from "./vague";
import { newId, sortItems } from "./verify";

/**
 * The client-reply loop: what the client answered, turned into proposed changes
 * the owner approves or rejects. Nothing changes the review until it is accepted.
 */

/** One reply from the client, as received (personal details hidden). */
export interface ClientReply {
  id: string;
  via: "link" | "paste";
  at: number;
  text: string;
}

/** A proposed change to one decision, taken from a reply. */
export interface Proposal {
  /** Stable for the same answer, so a rejected answer doesn't come back. */
  key: string;
  replyId: string;
  category: CategoryId;
  /** "open" = the client answered but didn't decide (e.g. "not sure yet"). */
  label: "confirmed" | "unclear" | "open";
  statement: string;
  /** The client's exact words this is based on. */
  quote: string;
  reason: string;
  /** The question this answers, in English, when known. */
  question: string | null;
}

/** An answer to one question, from the answer link or a numbered reply. */
export interface QuestionAnswer {
  questionId: string;
  category: CategoryId | null;
  question: string;
  answer: string;
}

export { MAX_ANSWER_CHARS, MAX_NOTE_CHARS, MAX_REPLY_CHARS } from "./limits";

const NON_ANSWER =
  /^(?:\?+|-+|\.+|n\/?a|nil|none|no|nothing|nothing yet|no idea|not sure(?: yet)?|unsure|don'?t know(?: yet)?|idk|tbd|later|will (?:tell|let you know|confirm) later|let me (?:check|think)|pata nahi|pta nahi|abhi (?:nahi )?pata nahi|abhi nahi pata|maloom nahi|baad (?:mein|me) bata(?:enge|unga|ungi|te hain|yenge)|सोचकर बताएंगे|पता नहीं|अभी पता नहीं|बाद में बताएंगे|बाद में बताऊंगा)[\s.!]*$/iu;

const DELEGATED =
  /(?:you decide|your call|up to you|whatever you (?:think|suggest|feel)|you (?:can )?choose|i(?:'ll| will) leave it to you|aap (?:hi )?(?:decide|dekh|choose|tay) (?:karo|kar lo|kar lijiye|lo|lijiye|kijiye)|jo aapko (?:theek|thik|sahi|accha|achha) lage|aap (?:hi )?bata(?:o|iye|ein|do)|आप (?:ही )?(?:तय|देख|चुन) (?:कर )?(?:करो|लो|लीजिए|कीजिए|दीजिए)|जो आपको (?:ठीक|सही|अच्छा) लगे)/iu;

const HAS_AMOUNT = /\d|hazaa?r|हज़ार|हजार|lakh|lac|लाख|thousand|crore|करोड़/iu;
const HAS_TIME =
  /\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month|day|din|hafte|hafta|mahin|saal|year|diwali|holi|eid|christmas|new year|जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर|हफ्त|हफ़्त|महीन|दिन|साल|दिवाली|होली/iu;

/** Words placed before a bare answer so the rules read it the way it was meant ("25k" answering the budget question). */
const CUE: Partial<Record<CategoryId, string>> = {
  budget: "Budget: ",
  deadline: "Needed by ",
};

const clip = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const at = Math.max(cut.lastIndexOf(" "), max - 15);
  return `${cut.slice(0, at).replace(/[,;:\s]+$/, "")}…`;
};

/** The sentence(s) of `text` around [start, end), at most `max` characters, as an exact substring. */
function sentenceAround(text: string, start: number, end: number, max = 220): string {
  let a = start;
  while (a > 0 && !/[.!?।\n]/.test(text[a - 1]) && start - a < max) a--;
  let b = end;
  while (b < text.length && !/[.!?।\n]/.test(text[b]) && b - a < max) b++;
  if (b < text.length && /[.!?।]/.test(text[b])) b++;
  return text.slice(a, b).trim();
}

/** A short exact excerpt of an answer to quote. */
function quoteOf(answer: string): string {
  const t = answer.trim();
  if (t.length <= 220) return t;
  return sentenceAround(t, 0, 1);
}

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

export const proposalKey = (replyId: string, category: CategoryId, words: string) =>
  `${replyId}:${category}:${hash(words.replace(/\s+/g, " ").trim().toLowerCase())}`;

/**
 * Reads one answer to a known question. The same checks as a request: vague words
 * keep the point Unclear, a budget needs an amount and a deadline needs a date or
 * duration, and the quote is the client's own words.
 */
export function classifyAnswer(
  category: CategoryId,
  answer: string,
  type: ProjectType,
  replyId: string,
  question: string | null = null,
): Proposal | null {
  const text = answer.trim();
  if (!text) return null;
  const base = { key: proposalKey(replyId, category, text), replyId, category, question };
  const label = decisionFor(category, type).label;

  if (NON_ANSWER.test(text)) {
    return { ...base, label: "open", statement: `${label}: not decided yet`, quote: quoteOf(text), reason: "The client hasn’t decided yet. Ask again later." };
  }
  const delegated = text.match(DELEGATED);
  if (delegated) {
    return {
      ...base,
      label: "unclear",
      statement: `${label}: left to you`,
      quote: quoteOf(text),
      reason: "The client left this to you. Suggest one option and get a clear yes.",
    };
  }

  // A rule that recognises this decision in the answer gives the clearest statement.
  const cue = CUE[category] ?? "";
  const findings = runRules(cue + text).filter((f) => f.category === category && f.end > cue.length);
  const confirmed = findings.find((f) => f.label === "confirmed");
  const vague = findVagueTerms(text).filter((h) => h.category === category);

  if (confirmed && !vague.length) {
    const start = Math.max(0, confirmed.start - cue.length);
    const end = confirmed.end - cue.length;
    return {
      ...base,
      label: "confirmed",
      statement: confirmed.statement,
      quote: text.length <= 220 ? text : sentenceAround(text, start, end),
      reason: "Answered clearly in the client’s reply.",
    };
  }
  if (vague.length) {
    const v = vague[0];
    return {
      ...base,
      label: "unclear",
      statement: `${label}: ${clip(text, 90)}`,
      quote: text.length <= 220 ? text : sentenceAround(text, v.start, v.end),
      reason: `Still vague: “${v.term}”. ${v.why}`,
    };
  }
  if (category === "budget" && !HAS_AMOUNT.test(text)) {
    return { ...base, label: "unclear", statement: `${label}: ${clip(text, 90)}`, quote: quoteOf(text), reason: "No amount given yet." };
  }
  if (category === "deadline" && !HAS_TIME.test(text)) {
    return { ...base, label: "unclear", statement: `${label}: ${clip(text, 90)}`, quote: quoteOf(text), reason: "No date or time frame given yet." };
  }
  return {
    ...base,
    label: "confirmed",
    statement: `${label}: ${clip(text, 90)}`,
    quote: quoteOf(text),
    reason: "Answered in the client’s reply.",
  };
}

/** Proposals from answers to known questions (the answer link, or a numbered reply). */
export function proposalsFromAnswers(answers: QuestionAnswer[], type: ProjectType, replyId: string): Proposal[] {
  const out: Proposal[] = [];
  for (const a of answers) {
    if (!a.category) continue;
    const p = classifyAnswer(a.category, a.answer, type, replyId, a.question);
    if (p) out.push(p);
  }
  return out;
}

/** Extra points from free text ("anything else?") that the rules recognise. */
export function proposalsFromNote(note: string, replyId: string): Proposal[] {
  const text = note.trim();
  if (!text) return [];
  return runRules(text)
    .filter((f) => f.label === "confirmed")
    .map((f) => {
      const quote = sentenceAround(text, f.start, f.end);
      return {
        key: proposalKey(replyId, f.category, quote),
        replyId,
        category: f.category,
        label: "confirmed" as const,
        statement: f.statement,
        quote,
        reason: "Mentioned in the client’s reply.",
        question: null,
      };
    });
}

/** Proposals from a pasted reply checked by the analysis pipeline (AI and rules, quotes verified against the reply). */
export function proposalsFromAnalysis(result: AnalysisResult, replyId: string): Proposal[] {
  return result.items
    .filter((it) => it.label !== "missing" && it.quote)
    .map((it) => ({
      key: proposalKey(replyId, it.category, it.quote as string),
      replyId,
      category: it.category,
      label: it.label as "confirmed" | "unclear",
      statement: it.statement,
      quote: it.quote as string,
      reason: it.label === "confirmed" ? "Stated in the client’s reply." : it.reason,
      question: null,
    }));
}

/**
 * A reply written as a numbered list ("1. 25k 2. by 15 Jan …") is matched to the
 * questions in the order they were sent. Returns null when it isn't numbered.
 */
export function splitNumberedReply(
  text: string,
  questions: { id: string; category: CategoryId | null; text: string }[],
): QuestionAnswer[] | null {
  const parts = [...text.matchAll(/(?:^|\n)\s*(?:q\s*)?(\d{1,2})\s*[.):\-]\s*([\s\S]*?)(?=\n\s*(?:q\s*)?\d{1,2}\s*[.):\-]|$)/gi)];
  if (parts.length < 2) return null;
  const out: QuestionAnswer[] = [];
  for (const m of parts) {
    const n = Number(m[1]);
    const q = questions[n - 1];
    const answer = m[2].trim();
    if (!q || !answer) continue;
    out.push({ questionId: q.id, category: q.category, question: q.text, answer });
  }
  return out.length >= 2 ? out : null;
}

/** Drops proposals already handled, already waiting, or saying what the review already says. */
export function freshProposals(
  incoming: Proposal[],
  items: ReviewItem[],
  pending: Proposal[],
  handled: string[],
): Proposal[] {
  const seen = new Set([...handled, ...pending.map((p) => p.key)]);
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const known = new Set(items.filter((i) => i.label === "confirmed").map((i) => `${i.category}|${norm(i.statement)}`));
  const out: Proposal[] = [];
  for (const p of incoming) {
    if (seen.has(p.key)) continue;
    if (p.label === "confirmed" && known.has(`${p.category}|${norm(p.statement)}`)) continue;
    seen.add(p.key);
    out.push(p);
  }
  return out;
}

/** Decisions that have one answer: a confirmed reply replaces what was there. */
const SINGLE: CategoryId[] = ["deliverable", "budget", "deadline", "size", "platforms"];

/** What accepting a proposal would replace in the review. */
export function replacedBy(p: Proposal, items: ReviewItem[]): ReviewItem[] {
  if (p.label === "open") return [];
  return items.filter(
    (it) =>
      it.category === p.category &&
      (it.label !== "confirmed" || (p.label === "confirmed" && SINGLE.includes(p.category))),
  );
}

/** The review after accepting a proposal: open or vague points it answers are replaced by the reply's point. */
export function acceptIntoItems(items: ReviewItem[], p: Proposal, type: ProjectType): ReviewItem[] {
  if (p.label === "open") return items;
  const gone = new Set(replacedBy(p, items).map((i) => i.id));
  const next: ReviewItem = {
    id: newId("r"),
    category: p.category,
    label: p.label,
    statement: p.statement,
    quote: p.quote,
    span: null,
    reason: p.reason,
    question: "",
    source: "reply",
    edited: false,
    replyId: p.replyId,
  };
  return sortItems([...items.filter((i) => !gone.has(i.id)), next], type);
}

/** A reply as stored: personal details hidden, length capped. */
export function makeReply(via: ClientReply["via"], text: string, at = Date.now()): ClientReply {
  return { id: newId("reply"), via, at, text: maskContacts(text.trim()).text.slice(0, MAX_REPLY_CHARS) };
}

/** Answers from the link as one readable text, for the record. */
export function answersAsText(answers: QuestionAnswer[], note: string): string {
  const parts = answers.filter((a) => a.answer.trim()).map((a) => `Q: ${a.question}\nA: ${a.answer.trim()}`);
  if (note.trim()) parts.push(`Anything else: ${note.trim()}`);
  return parts.join("\n\n");
}
