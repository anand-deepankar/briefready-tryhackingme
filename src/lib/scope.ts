import { decisionFor, isRequired } from "./decisions";
import { proposalKey, type Proposal } from "./reply";
import type { CategoryId, Lang, ProjectType, ReviewItem } from "./types";

/**
 * Scope-change checker: a new message from the client, read the same way as a
 * request, compared with what the brief already says. It sorts each ask into
 * already agreed, a new ask (outside the brief), a change to something agreed,
 * an answer to a point that was still open, or still unclear.
 */

export type ScopeKind = "new" | "change" | "open" | "agreed" | "unclear";

export interface ScopeFinding {
  key: string;
  kind: ScopeKind;
  category: CategoryId;
  label: string;
  statement: string;
  quote: string;
  /** What the brief said before, for a change. */
  was: string | null;
}

/** Decisions with one answer: a different confirmed value is a change, not an addition. */
const SINGLE: CategoryId[] = ["deliverable", "budget", "deadline", "size", "platforms"];
/** Decisions that are work: an extra one is a new ask, even if the decision was open. */
const WORK: CategoryId[] = ["features", "payments", "accounts", "admin", "shipping", "app_store", "after_launch", "content"];

const STOP = new Set(["a", "an", "the", "and", "or", "of", "to", "for", "with", "in", "on", "our", "your", "we", "i", "is", "be", "it", "size", "pages", "budget", "deadline", "date", "given", "mentions", "delivery"]);
const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}₹]+/gu, " ")
      .split(" ")
      .filter((w) => w && !STOP.has(w)),
  );

/** True when two statements say the same thing in other words. */
export function similar(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return false;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / Math.min(x.size, y.size) >= 0.6;
}

export function checkScope(
  items: ReviewItem[],
  found: { category: CategoryId; label: string; statement: string; quote: string | null }[],
  type: ProjectType,
  messageId: string,
): ScopeFinding[] {
  const out: ScopeFinding[] = [];
  const seen = new Set<string>();
  for (const f of found) {
    if (f.label === "missing" || !f.quote) continue;
    const label = decisionFor(f.category, type).label;
    const key = proposalKey(messageId, f.category, f.quote);
    if (seen.has(key)) continue;
    seen.add(key);
    const base = { key, category: f.category, label, statement: f.statement, quote: f.quote };
    const agreed = items.filter((i) => i.category === f.category && i.label === "confirmed");
    if (f.label === "unclear") {
      out.push({ ...base, kind: "unclear", was: null });
      continue;
    }
    if (agreed.some((a) => similar(a.statement, f.statement) || (a.quote && similar(a.quote, f.quote as string)))) {
      out.push({ ...base, kind: "agreed", was: null });
      continue;
    }
    if (agreed.length && SINGLE.includes(f.category)) {
      out.push({ ...base, kind: "change", was: agreed.map((a) => a.statement).join("; ") });
      continue;
    }
    if (WORK.includes(f.category) || !isRequired(f.category, type)) {
      out.push({ ...base, kind: "new", was: null });
      continue;
    }
    out.push({ ...base, kind: agreed.length ? "new" : "open", was: null });
  }
  const order: Record<ScopeKind, number> = { change: 0, new: 1, open: 2, unclear: 3, agreed: 4 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}

/** A finding as a change the owner can add to the brief (reusing the reply loop's accept). */
export function asProposal(f: ScopeFinding, messageId: string): Proposal {
  return {
    key: f.key,
    replyId: messageId,
    category: f.category,
    label: f.kind === "unclear" ? "unclear" : "confirmed",
    statement: f.statement,
    quote: f.quote,
    reason:
      f.kind === "change"
        ? `Changed by the client in a later message (was: ${f.was}).`
        : f.kind === "new"
          ? "Added by the client in a later message."
          : "Stated in a later message from the client.",
    question: null,
  };
}

const list = (xs: string[], and: string) =>
  xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${and} ${xs[xs.length - 1]}`;

/** A reply to send the client, in their language. */
export function scopeReply(findings: ScopeFinding[], lang: Lang, type: ProjectType = "website"): string {
  const lc = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
  const fresh = findings
    .filter((f) => f.kind === "new")
    .map((f) => (f.category === "features" ? `${lang === "en" ? "the " : ""}${lc(f.statement)}` : lc(f.statement)));
  const changed = findings.filter((f) => f.kind === "change").map((f) => decisionFor(f.category, type).label.toLowerCase());
  const unclear = findings.filter((f) => f.kind === "unclear").map((f) => `“${f.quote}”`);
  const parts: string[] = [];
  if (lang === "hinglish") {
    if (fresh.length) parts.push(`${list(fresh, "aur")} zaroor ho sakta hai. Ye humare final brief mein nahi tha, isliye shuru karne se pehle updated quote aur timeline bheji jayegi.`);
    if (changed.length) parts.push(`Aapne ${list(changed, "aur")} badla hai. Brief update kiya ja raha hai; isse price aur timeline par asar pad sakta hai.`);
    if (unclear.length) parts.push(`${list(unclear, "aur")} ke baare mein thoda aur bata sakte hain?`);
    if (!parts.length) parts.push("Ye sab pehle se brief mein hai, koi badlav ki zaroorat nahi.");
    return parts.join(" ");
  }
  if (lang === "hi") {
    if (fresh.length) parts.push(`${list(fresh, "और")} ज़रूर हो सकता है। यह हमारे तय किए गए ब्रीफ़ में नहीं था, इसलिए शुरू करने से पहले नया कोटेशन और समय-सीमा भेजी जाएगी।`);
    if (changed.length) parts.push(`आपने ${list(changed, "और")} बदला है। ब्रीफ़ अपडेट किया जा रहा है; इससे कीमत और समय-सीमा पर असर पड़ सकता है।`);
    if (unclear.length) parts.push(`${list(unclear, "और")} के बारे में थोड़ा और बता सकते हैं?`);
    if (!parts.length) parts.push("यह सब पहले से ब्रीफ़ में है, कोई बदलाव ज़रूरी नहीं।");
    return parts.join(" ");
  }
  if (fresh.length) parts.push(`Happy to help with ${list(fresh, "and")}. ${fresh.length === 1 ? "It wasn’t" : "These weren’t"} in the brief we agreed, so I’ll send an updated quote and timeline before starting on ${fresh.length === 1 ? "it" : "them"}.`);
  if (changed.length) parts.push(`You’ve changed the ${list(changed, "and")}. I’ll update the brief; this may affect the price and timeline.`);
  if (unclear.length) parts.push(`Could you tell me a bit more about ${list(unclear, "and")}?`);
  if (!parts.length) parts.push("That’s already in the brief we agreed, so nothing changes.");
  return parts.join(" ");
}
