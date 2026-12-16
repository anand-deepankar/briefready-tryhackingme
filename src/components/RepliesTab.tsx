"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LANG_LABEL, decisionFor } from "@/lib/decisions";
import {
  MAX_REPLY_CHARS,
  answersAsText,
  makeReply,
  proposalsFromAnalysis,
  proposalsFromAnswers,
  proposalsFromNote,
  replacedBy,
  splitNumberedReply,
  type ClientReply,
  type Proposal,
  type QuestionAnswer,
} from "@/lib/reply";
import { nudgeText } from "@/lib/nudge";
import { asProposal, checkScope, scopeReply, type ScopeFinding, type ScopeKind } from "@/lib/scope";
import { acceptProposals, typeOf, withReply, type QuestionRow, type Session } from "@/lib/session";
import { newId } from "@/lib/verify";
import type { AnalysisResult, CategoryId, Lang, ProjectType, ReviewItem } from "@/lib/types";
import { VISIBLE_QUESTIONS } from "@/lib/compose";
import { chatText, type ImportedFile } from "@/lib/importFile";
import { ChatPicker, FileImportButton } from "./FileImport";
import { CopyButton, LabelBadge } from "./ui";

// ---------------------------------------------------------------------------
// Keys for answer links stay in this browser only.
// ---------------------------------------------------------------------------

const KEYS = "briefready:reply-keys";
type LinkKeys = { owner: string; answer: string };

function readKeys(): Record<string, LinkKeys> {
  try {
    return JSON.parse(localStorage.getItem(KEYS) || "{}") as Record<string, LinkKeys>;
  } catch {
    return {};
  }
}

function writeKeys(id: string, keys: LinkKeys | null) {
  try {
    const all = readKeys();
    if (keys) all[id] = keys;
    else delete all[id];
    localStorage.setItem(KEYS, JSON.stringify(all));
  } catch {
    // Storage blocked: the link still works, but answers can only be read in this tab.
  }
}

export function answerUrl(id: string, answerKey: string): string {
  return `${window.location.origin}/answer#${id}.${answerKey}`;
}

interface LinkView {
  id: string;
  title: string;
  lang: Lang;
  questions: { id: string; category: CategoryId | null; text: string; english: string | null }[];
  answers: Record<string, string>;
  note: string;
  answeredAt: number | null;
  version: number;
}

export interface LinkStatus {
  state: "none" | "checking" | "ready" | "gone" | "elsewhere" | "error";
  answered: number;
  total: number;
  answeredAt: number | null;
  checkedAt: number | null;
}

/**
 * Watches the answer link: checks for answers when the page opens, every 30
 * seconds while it is visible, and on request. New answers become proposals.
 */
export function useAnswerLink({
  session,
  update,
  enabled,
  ownerSignedIn,
  announce,
}: {
  session: Session | null;
  update: (fn: (s: Session) => Session) => void;
  enabled: boolean;
  ownerSignedIn: boolean;
  announce: (msg: string) => void;
}) {
  const link = session?.replyLink ?? null;
  const [status, setStatus] = useState<LinkStatus>({ state: "none", answered: 0, total: 0, answeredAt: null, checkedAt: null });
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  const busy = useRef(false);

  const check = useCallback(
    async (manual = false) => {
      if (!link || busy.current) return;
      const keys = readKeys()[link.id];
      if (!keys && !ownerSignedIn) {
        setStatus((s) => ({ ...s, state: "elsewhere" }));
        return;
      }
      busy.current = true;
      if (manual) setStatus((s) => ({ ...s, state: "checking" }));
      try {
        const res = await fetch(`/api/replies/${link.id}`, {
          cache: "no-store",
          headers: keys ? { "x-reply-key": keys.owner } : {},
        });
        if (res.status === 404) {
          setStatus((s) => ({ ...s, state: "gone", checkedAt: Date.now() }));
          return;
        }
        if (!res.ok) throw new Error();
        const { link: v } = (await res.json()) as { link: LinkView };
        const qa: QuestionAnswer[] = v.questions
          .filter((q) => v.answers[q.id])
          .map((q) => ({ questionId: q.id, category: q.category, question: q.english ?? q.text, answer: v.answers[q.id] }));
        setStatus({
          state: "ready",
          answered: qa.length,
          total: v.questions.length,
          answeredAt: v.answeredAt,
          checkedAt: Date.now(),
        });
        const current = sessionRef.current;
        if (!current || (!qa.length && !v.note)) {
          if (manual) announce("No answers yet.");
          return;
        }
        const reply: ClientReply = { id: `link-${v.id}`, via: "link", at: v.answeredAt ?? Date.now(), text: answersAsText(qa, v.note).slice(0, MAX_REPLY_CHARS) };
        const type = typeOf(current);
        const proposals = [...proposalsFromAnswers(qa, type, reply.id), ...proposalsFromNote(v.note, reply.id)];
        const { added } = withReply(current, reply, proposals);
        if (added) {
          update((s) => withReply(s, reply, proposals).session);
          announce(`${added} new answer${added === 1 ? "" : "s"} from the client to review.`);
          notifyAnswers(added);
        } else if (manual) {
          announce("No new answers since the last check.");
        }
      } catch {
        setStatus((s) => ({ ...s, state: "error" }));
      } finally {
        busy.current = false;
      }
    },
    [link, ownerSignedIn, update, announce],
  );

  useEffect(() => {
    if (!enabled || !link) return;
    const first = setTimeout(() => void check(), 0);
    const tick = () => {
      if (document.visibilityState === "visible") void check();
    };
    const t = setInterval(tick, 30_000);
    window.addEventListener("focus", tick);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener("focus", tick);
    };
  }, [enabled, link, check]);

  return { status: link ? status : { ...status, state: "none" as const }, check };
}

// ---------------------------------------------------------------------------
// Alerts when the client answers (this browser only)
// ---------------------------------------------------------------------------

const ALERTS = "briefready:alerts";

function alertsOn(): boolean {
  try {
    return localStorage.getItem(ALERTS) === "1" && "Notification" in window && Notification.permission === "granted";
  } catch {
    return false;
  }
}

/** A system notification when new answers arrive while the page is in the background. */
export function notifyAnswers(count: number) {
  if (!alertsOn() || document.visibilityState === "visible") return;
  try {
    const n = new Notification("New answers from your client", {
      body: `${count} answer${count === 1 ? "" : "s"} to review in BriefReady.`,
      tag: "briefready-answers",
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Some browsers only allow notifications from a service worker; the tab title still shows the count.
  }
}

function AlertsToggle({ announce }: { announce: (msg: string) => void }) {
  const [state, setState] = useState<"unsupported" | "off" | "on" | "blocked" | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      if (!("Notification" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("blocked");
      setState(alertsOn() ? "on" : "off");
    }, 0);
    return () => clearTimeout(t);
  }, []);
  if (state === null) return null;
  if (state === "unsupported")
    return <p className="mt-2 text-xs text-ivory-100/55">This browser can’t show alerts. The tab title shows a count when answers arrive.</p>;
  if (state === "blocked")
    return (
      <p className="mt-2 text-xs text-ivory-100/55">
        Alerts are blocked for this site. Allow notifications in the browser’s site settings to turn them on. The tab title still shows a count.
      </p>
    );
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ivory-100/60">
      {state === "on" ? (
        <>
          <span>Alerts are on in this browser while BriefReady is open.</span>
          <button
            type="button"
            className="underline underline-offset-2 hover:text-gold-200"
            onClick={() => {
              try {
                localStorage.removeItem(ALERTS);
              } catch {}
              setState("off");
              announce("Alerts turned off.");
            }}
          >
            Turn off
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn-glass px-3 py-1 text-xs"
          onClick={async () => {
            const p = await Notification.requestPermission();
            if (p === "granted") {
              try {
                localStorage.setItem(ALERTS, "1");
              } catch {}
              setState("on");
              announce("Alerts on. You’ll get one when the client answers, while this page is open.");
            } else setState(p === "denied" ? "blocked" : "off");
          }}
        >
          Alert me when the client answers
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The tab
// ---------------------------------------------------------------------------

const ago = (t: number) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
};

export function RepliesTab({
  session,
  questions,
  lang,
  noun,
  status,
  onCheck,
  update,
  onAccept,
  onReject,
  announce,
}: {
  session: Session;
  questions: QuestionRow[];
  lang: Lang;
  noun: string;
  status: LinkStatus;
  onCheck: () => void;
  update: (fn: (s: Session) => Session) => void;
  onAccept: (keys: string[]) => void;
  onReject: (keys: string[]) => void;
  announce: (msg: string) => void;
}) {
  const type = typeOf(session);
  const pending = session.pendingProposals ?? [];
  const decide = pending.filter((p) => p.label !== "open");
  const clear = decide.filter((p) => p.label === "confirmed");

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-gold-300/15 bg-white/5 p-4 text-sm leading-relaxed text-ivory-100/80">
        <p>
          Get the answers back here. Send the client a private link, or paste what they replied. Each answer is checked the
          same way as the request: a clear answer becomes Confirmed with the client’s words quoted, a vague one stays
          Unclear. <strong className="font-semibold text-gold-200">Nothing changes until you accept it.</strong>
        </p>
      </div>

      {pending.length > 0 && (
        <section aria-labelledby="proposals-h" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="proposals-h" className="font-display text-2xl font-semibold text-ivory-50">
              Answers to review <span className="text-gold-300">({pending.length})</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {clear.length > 1 && (
                <button type="button" className="btn-gold text-sm" onClick={() => onAccept(clear.map((p) => p.key))}>
                  Accept all {clear.length} clear answers
                </button>
              )}
              {decide.length > 1 && (
                <button type="button" className="btn-glass text-sm" onClick={() => onReject(pending.map((p) => p.key))}>
                  Reject all
                </button>
              )}
            </div>
          </div>
          <ul className="space-y-3">
            {pending.map((p) => (
              <ProposalCard
                key={p.key}
                p={p}
                type={type}
                items={session.items}
                onAccept={() => onAccept([p.key])}
                onReject={() => onReject([p.key])}
              />
            ))}
          </ul>
        </section>
      )}

      <AnswerLinkCard session={session} questions={questions} lang={lang} noun={noun} status={status} onCheck={onCheck} update={update} announce={announce} />
      <PasteReplyCard session={session} questions={questions} update={update} announce={announce} />
      <ScopeCheckCard session={session} lang={lang} update={update} announce={announce} />

      {(session.replies?.length ?? 0) > 0 && (
        <section aria-labelledby="received-h">
          <h3 id="received-h" className="mb-2 text-sm font-semibold text-gold-200">
            Replies received
          </h3>
          <ul className="space-y-2">
            {[...(session.replies ?? [])].reverse().map((r) => (
              <li key={r.id} className="rounded-xl border border-gold-300/15 bg-black/15">
                <details>
                  <summary className="focus-gold cursor-pointer rounded-xl px-4 py-2.5 text-sm text-ivory-100/80">
                    {r.via === "link" ? "Answered on the link" : "Pasted reply"} · {ago(r.at)}
                  </summary>
                  <p className="whitespace-pre-wrap px-4 pb-3 text-sm leading-relaxed text-ivory-100/75">{r.text}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function describeCurrent(p: Proposal, items: ReviewItem[]): { label: ReviewItem["label"] | null; text: string } {
  const before = p.label === "open" ? items.filter((i) => i.category === p.category) : replacedBy(p, items);
  if (!before.length) return { label: null, text: "New point" };
  const first = before.find((b) => b.label === "confirmed") ?? before.find((b) => b.label === "unclear") ?? before[0];
  const text = first.label === "missing" ? "Not mentioned yet" : first.quote ? `“${first.quote}”` : first.statement;
  return { label: first.label, text };
}

function ProposalCard({
  p,
  type,
  items,
  onAccept,
  onReject,
}: {
  p: Proposal;
  type: ProjectType;
  items: ReviewItem[];
  onAccept: () => void;
  onReject: () => void;
}) {
  const now = describeCurrent(p, items);
  const label = decisionFor(p.category, type).label;
  const open = p.label === "open";
  return (
    <li className="rounded-2xl border border-gold-300/20 bg-black/20 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-ivory-50">{label}</span>
        <span className="flex items-center gap-1.5 text-ivory-100/60">
          {now.label ? <LabelBadge label={now.label} /> : <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-xs">New</span>}
          <span aria-hidden="true">→</span>
          <span className="sr-only">becomes</span>
          {open ? (
            <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-xs font-semibold">Still open</span>
          ) : (
            <LabelBadge label={p.label as "confirmed" | "unclear"} />
          )}
        </span>
      </div>
      {p.question && <p className="mt-2 text-xs text-ivory-100/55">Asked: {p.question}</p>}
      <blockquote className="mt-2 border-l-2 border-gold-400/60 pl-3">
        <p className="font-display text-lg italic leading-snug text-ivory-50">“{p.quote}”</p>
        <footer className="text-xs font-semibold text-gold-300">From the client’s reply</footer>
      </blockquote>
      {!open && (
        <p className="mt-2 text-sm text-ivory-100/85">
          <span className="text-ivory-100/55">Will read: </span>
          {p.statement}
        </p>
      )}
      <p className="mt-1 text-xs text-ivory-100/55">
        {p.reason}
        {now.label && now.label !== "missing" && !open && <> Replaces {now.text}.</>}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {open ? (
          <button type="button" className="btn-glass text-sm" onClick={onReject}>
            Dismiss
          </button>
        ) : (
          <>
            <button type="button" className="btn-gold text-sm" onClick={onAccept}>
              Accept
            </button>
            <button type="button" className="btn-glass text-sm" onClick={onReject}>
              Reject
            </button>
          </>
        )}
      </div>
    </li>
  );
}

function AnswerLinkCard({
  session,
  questions,
  lang,
  noun,
  status,
  onCheck,
  update,
  announce,
}: {
  session: Session;
  questions: QuestionRow[];
  lang: Lang;
  noun: string;
  status: LinkStatus;
  onCheck: () => void;
  update: (fn: (s: Session) => Session) => void;
  announce: (msg: string) => void;
}) {
  const link = session.replyLink ?? null;
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [keys, setKeys] = useState<LinkKeys | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setKeys(link ? (readKeys()[link.id] ?? null) : null), 0);
    return () => clearTimeout(t);
  }, [link]);

  const sendable = questions.filter((q) => q.text.trim());
  const toSend = all ? sendable : sendable.slice(0, VISIBLE_QUESTIONS);

  async function create() {
    if (creating || !toSend.length) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/replies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `Questions about your ${noun}`,
          lang,
          questions: toSend.map((q) => ({ id: q.id, category: q.category, text: q.text.trim(), english: q.english })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; ownerKey?: string; answerKey?: string; createdAt?: number; error?: string };
      if (!res.ok || !data.id || !data.ownerKey || !data.answerKey) throw new Error(data.error || "The link couldn’t be made. Try again.");
      // Replace an older link: delete it so the client can't keep answering the old questions.
      const old = link && readKeys()[link.id];
      if (link && old) {
        void fetch(`/api/replies/${link.id}`, { method: "DELETE", headers: { "x-reply-key": old.owner } }).catch(() => undefined);
        writeKeys(link.id, null);
      }
      const k = { owner: data.ownerKey, answer: data.answerKey };
      writeKeys(data.id, k);
      setKeys(k);
      update((s) => ({ ...s, replyLink: { id: data.id as string, createdAt: data.createdAt ?? Date.now(), questions: toSend.length } }));
      announce("Answer link ready. Copy it and send it to the client.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The link couldn’t be made. Check your connection and try again.");
    } finally {
      setCreating(false);
    }
  }

  async function remove() {
    if (!link) return;
    const k = readKeys()[link.id];
    try {
      await fetch(`/api/replies/${link.id}`, { method: "DELETE", headers: k ? { "x-reply-key": k.owner } : {} });
    } catch {
      // It expires on its own after 30 days.
    }
    writeKeys(link.id, null);
    setKeys(null);
    update((s) => ({ ...s, replyLink: null }));
    announce("Answer link deleted.");
  }

  const url = link && keys ? answerUrl(link.id, keys.answer) : null;
  const waText = url ? `${lang === "hi" ? "कुछ सवाल, जवाब यहाँ दे दीजिए:" : lang === "hinglish" ? "Kuch sawaal hain, jawab yahan de dijiye:" : "A few quick questions before I send the quote:"} ${url}` : "";

  return (
    <section aria-labelledby="link-h" className="rounded-2xl border border-gold-300/20 bg-white/5 p-4 sm:p-5">
      <h3 id="link-h" className="font-display text-2xl font-semibold text-ivory-50">
        Answer link
      </h3>
      {!link && (
        <>
          <p className="mt-1 text-sm leading-relaxed text-ivory-100/75">
            The client opens a simple page, answers {toSend.length} question{toSend.length === 1 ? "" : "s"} in {LANG_LABEL[lang]}, and
            you see the answers here. No sign-up for either of you.
          </p>
          {sendable.length > VISIBLE_QUESTIONS && (
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-ivory-100/80">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="h-4 w-4 accent-[#c9a04e]" />
              Send all {sendable.length} questions, not only the top {VISIBLE_QUESTIONS}
            </label>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className="btn-gold text-sm" onClick={create} disabled={creating || !toSend.length}>
              {creating ? "Making the link…" : "Create answer link"}
            </button>
            {!toSend.length && <span className="text-sm text-ivory-100/60">There are no open questions to send.</span>}
          </div>
          {error && (
            <p role="alert" className="mt-3 rounded-lg border border-[#c94b5d]/50 bg-[#a3283a]/25 px-3 py-2 text-sm text-[#ffd5db]">
              {error}
            </p>
          )}
          <p className="mt-3 text-xs leading-relaxed text-ivory-100/55">
            Only the questions and the client’s answers are stored, with personal details hidden, for 30 days. Your review stays in
            this browser. Anyone with the link can answer, so send it only to the client.
          </p>
        </>
      )}

      {link && (
        <>
          <p className="mt-1 text-sm text-ivory-100/75">
            {status.state === "gone"
              ? "This link has expired or was deleted. Make a new one to keep collecting answers."
              : status.state === "elsewhere"
                ? "This link was made in another browser. Open BriefReady there to see the answers, or make a new link here."
                : status.answeredAt
                  ? `The client answered ${status.answered} of ${status.total} question${status.total === 1 ? "" : "s"}, ${ago(status.answeredAt)}.`
                  : `Waiting for the client to answer ${link.questions} question${link.questions === 1 ? "" : "s"}.`}
            {status.state === "error" && " The last check failed; it will try again shortly."}
          </p>
          {url && status.state !== "gone" && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label htmlFor="answer-url" className="sr-only">
                Answer link
              </label>
              <input
                id="answer-url"
                readOnly
                value={url}
                onFocus={(e) => e.currentTarget.select()}
                className="field-dark min-w-0 flex-1 basis-64 px-3 py-2 text-sm"
              />
              <CopyButton variant="gold" label="Copy link" getText={() => url} onCopied={announce} />
              <a
                className="btn-glass text-sm"
                href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Send on WhatsApp
              </a>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {status.state !== "gone" && status.state !== "elsewhere" && (
              <button type="button" className="btn-glass text-sm" onClick={onCheck} disabled={status.state === "checking"}>
                {status.state === "checking" ? "Checking…" : "Check for answers"}
              </button>
            )}
            {(status.state === "gone" || status.state === "elsewhere") && (
              <button type="button" className="btn-gold text-sm" onClick={create} disabled={creating || !toSend.length}>
                {creating ? "Making the link…" : "Make a new link"}
              </button>
            )}
            {status.state !== "gone" && keys && (
              <button type="button" className="btn-glass text-sm" onClick={remove}>
                Delete link and answers
              </button>
            )}
          </div>
          {status.checkedAt && status.state === "ready" && (
            <p className="mt-2 text-xs text-ivory-100/50">Checks every 30 seconds while this page is open.</p>
          )}
          {status.state !== "gone" && status.state !== "elsewhere" && <AlertsToggle announce={announce} />}
          {url && status.state !== "gone" && status.state !== "elsewhere" && (status.answered < (status.total || link.questions)) && (
            <Reminder
              text={nudgeText({ lang, noun, url, answered: status.answered, total: status.total || link.questions })}
              announce={announce}
            />
          )}
          {error && (
            <p role="alert" className="mt-3 rounded-lg border border-[#c94b5d]/50 bg-[#a3283a]/25 px-3 py-2 text-sm text-[#ffd5db]">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function PasteReplyCard({
  session,
  questions,
  update,
  announce,
}: {
  session: Session;
  questions: QuestionRow[];
  update: (fn: (s: Session) => Session) => void;
  announce: (msg: string) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [file, setFile] = useState<{ file: ImportedFile; chosen: string | null } | null>(null);

  function fromFile(f: ImportedFile) {
    // In a chat the client is usually not the person who exported it; start with the last person to write.
    const chat = f.kind === "whatsapp" && f.people.length >= 2;
    const chosen = chat ? f.messages[f.messages.length - 1].name : null;
    setFile(chat ? { file: f, chosen } : null);
    setText((chat ? chatText(f.messages, chosen) : f.text).slice(0, MAX_REPLY_CHARS));
    setMessage(null);
  }

  async function check() {
    const reply = text.trim();
    if (busy) return;
    if (!reply) {
      setMessage({ tone: "error", text: "Paste the client’s reply first." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "reply", text: reply, asked: questions.slice(0, 20).map((q) => q.english ?? q.text) }),
      });
      const data = (await res.json().catch(() => ({}))) as { result?: AnalysisResult; error?: string };
      if (!res.ok || !data.result) throw new Error(data.error || `The reply couldn’t be checked (HTTP ${res.status}). Try again.`);
      const record = makeReply("paste", data.result.request);
      const type = typeOf(session);
      // A numbered reply is matched to the questions in order; anything else comes from reading the whole reply.
      const numbered = splitNumberedReply(data.result.request, questions);
      const byQuestion = numbered ? proposalsFromAnswers(numbered, type, record.id) : [];
      const covered = new Set(byQuestion.map((p) => p.category));
      const read = proposalsFromAnalysis(data.result, record.id).filter((p) => !covered.has(p.category));
      const proposals = [...byQuestion, ...read];
      const { added } = withReply(session, record, proposals);
      if (added) {
        update((s) => withReply(s, record, proposals).session);
        setText("");
        setFile(null);
        setMessage({
          tone: "ok",
          text: `${added} answer${added === 1 ? "" : "s"} found. Review ${added === 1 ? "it" : "them"} above.${
            data.result.mode === "rules" ? " Checked with built-in rules only, so some answers may be missed." : ""
          }`,
        });
        announce(`${added} answer${added === 1 ? "" : "s"} found in the reply.`);
      } else {
        setMessage({
          tone: "error",
          text: "No new answers found in that reply. If it answers the questions in order, number each answer (1. 2. 3.) and try again.",
        });
      }
    } catch (e) {
      setMessage({ tone: "error", text: e instanceof Error ? e.message : "The reply couldn’t be checked. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="paste-h" className="rounded-2xl border border-gold-300/20 bg-white/5 p-4 sm:p-5">
      <h3 id="paste-h" className="font-display text-2xl font-semibold text-ivory-50">
        Paste the client’s reply
      </h3>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ivory-100/75">From WhatsApp, email or anywhere. English, Hinglish or Hindi.</p>
        <FileImportButton
          onImported={fromFile}
          onError={(m) => setMessage({ tone: "error", text: m })}
          label="Upload a chat or email"
          className="btn-glass px-3 py-1 text-xs"
        />
      </div>
      {file && (
        <ChatPicker
          file={file.file}
          chosen={file.chosen}
          onChoose={(name, t) => {
            setFile({ ...file, chosen: name });
            setText(t.slice(0, MAX_REPLY_CHARS));
          }}
        />
      )}
      <label htmlFor="reply-text" className="sr-only">
        The client’s reply
      </label>
      <textarea
        id="reply-text"
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, MAX_REPLY_CHARS))}
        rows={4}
        placeholder="For example: 1. Around 25k  2. Need it live by 20 Jan  3. Pink and gold, like our Instagram"
        className="field-dark mt-3 w-full p-3 text-[15px] leading-relaxed"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-ivory-100/50">
          {text.length.toLocaleString("en-IN")} / {MAX_REPLY_CHARS.toLocaleString("en-IN")}
        </span>
        <button type="button" className="btn-gold text-sm" onClick={check} disabled={busy}>
          {busy ? "Checking the reply…" : "Check reply"}
        </button>
      </div>
      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
            message.tone === "error"
              ? "border-[#c94b5d]/50 bg-[#a3283a]/25 text-[#ffd5db]"
              : "border-[#5fa07d]/50 bg-[#3f7d5c]/25 text-[#d3f1df]"
          }`}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}

function Reminder({ text, announce }: { text: string; announce: (msg: string) => void }) {
  return (
    <div className="mt-4 rounded-xl border border-gold-300/15 bg-black/15 p-3">
      <h4 className="text-sm font-semibold text-gold-200">No answers yet? Send a reminder</h4>
      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ivory-100/80">{text}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <CopyButton label="Copy reminder" getText={() => text} onCopied={announce} />
        <a className="btn-glass text-sm" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
          Send on WhatsApp
        </a>
      </div>
    </div>
  );
}

const SCOPE_COUNT: Record<ScopeKind, [string, string]> = {
  change: ["change to the brief", "changes to the brief"],
  new: ["new ask", "new asks"],
  open: ["answer to an open point", "answers to open points"],
  unclear: ["unclear point", "unclear points"],
  agreed: ["already agreed", "already agreed"],
};

const SCOPE: Record<ScopeKind, { text: string; cls: string }> = {
  change: { text: "Changes the brief", cls: "bg-[#b86b12]/25 text-[#f8cb86] ring-[#d58a2c]/50" },
  new: { text: "New ask, not in the brief", cls: "bg-[#a3283a]/30 text-[#f7b3bd] ring-[#c94b5d]/50" },
  open: { text: "Answers an open point", cls: "bg-[#3f7d5c]/25 text-[#b5e6c9] ring-[#5fa07d]/50" },
  unclear: { text: "Unclear", cls: "bg-[#b86b12]/25 text-[#f8cb86] ring-[#d58a2c]/50" },
  agreed: { text: "Already in the brief", cls: "bg-white/10 text-ivory-100/80 ring-white/20" },
};

/** Scope-change checker: a later message from the client, compared with the agreed brief. */
function ScopeCheckCard({
  session,
  lang,
  update,
  announce,
}: {
  session: Session;
  lang: Lang;
  update: (fn: (s: Session) => Session) => void;
  announce: (msg: string) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; record: ClientReply; findings: ScopeFinding[] } | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const type = typeOf(session);

  async function check() {
    if (busy) return;
    const msg = text.trim();
    if (!msg) {
      setError("Paste the client’s new message first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "reply", text: msg, asked: [] }),
      });
      const data = (await res.json().catch(() => ({}))) as { result?: AnalysisResult; error?: string };
      if (!res.ok || !data.result) throw new Error(data.error || `The message couldn’t be checked (HTTP ${res.status}). Try again.`);
      const id = newId("msg");
      const record: ClientReply = { ...makeReply("paste", data.result.request), id };
      const findings = checkScope(session.items, data.result.items, type, id);
      setResult({ id, record, findings });
      setAdded([]);
      if (!findings.length) setError("Nothing in that message touches the brief. If it asks for something, try rephrasing it as a sentence.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The message couldn’t be checked. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function add(f: ScopeFinding) {
    if (!result || added.includes(f.key)) return;
    const p = asProposal(f, result.id);
    update((s) => acceptProposals(withReply(s, result.record, [p]).session, [p.key]));
    setAdded((a) => [...a, f.key]);
    announce(`${f.label} updated in the brief. The quote shows it as a new line to price.`);
  }

  const reply = result ? scopeReply(result.findings, lang, type) : "";
  const counts = result
    ? (["change", "new", "open", "unclear", "agreed"] as ScopeKind[]).map((k) => [k, result.findings.filter((f) => f.kind === k).length] as const).filter(([, n]) => n)
    : [];

  return (
    <section id="scope-card" aria-labelledby="scope-h" className="rounded-2xl border border-gold-300/20 bg-white/5 p-4 sm:p-5">
      <h3 id="scope-h" className="font-display text-2xl font-semibold text-ivory-50">
        Client asking for more?
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-ivory-100/75">
        Paste a later message. BriefReady reads it like a request and shows what’s already agreed, what’s new, and what would change the
        brief, with a reply you can send.
      </p>
      <label htmlFor="scope-text" className="sr-only">
        The client’s new message
      </label>
      <textarea
        id="scope-text"
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, MAX_REPLY_CHARS))}
        rows={3}
        placeholder="For example: Can we also add a blog? And the budget can go up to 35k."
        className="field-dark mt-3 w-full p-3 text-[15px] leading-relaxed"
      />
      <div className="mt-2 flex justify-end">
        <button type="button" className="btn-gold text-sm" onClick={check} disabled={busy}>
          {busy ? "Checking…" : "Check against the brief"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-[#c94b5d]/50 bg-[#a3283a]/25 px-3 py-2 text-sm text-[#ffd5db]">
          {error}
        </p>
      )}
      {result && result.findings.length > 0 && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-ivory-100/80" aria-live="polite">
            {counts.map(([k, n]) => `${n} ${SCOPE_COUNT[k][n === 1 ? 0 : 1]}`).join(", ")}.
          </p>
          <ul className="space-y-2">
            {result.findings.map((f) => (
              <li key={f.key} className="rounded-xl border border-gold-300/15 bg-black/20 p-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${SCOPE[f.kind].cls}`}>{SCOPE[f.kind].text}</span>
                  <span className="font-semibold text-ivory-50">{f.label}</span>
                </div>
                <p className="mt-1.5 font-display text-lg italic leading-snug text-ivory-50">“{f.quote}”</p>
                {f.was && <p className="mt-1 text-xs text-ivory-100/60">The brief says: {f.was}</p>}
                {f.kind !== "agreed" && (
                  <div className="mt-2">
                    {added.includes(f.key) ? (
                      <span className="text-xs font-semibold text-[#b5e6c9]">✓ Added to the brief</span>
                    ) : (
                      <button type="button" className="btn-glass px-3 py-1 text-xs" onClick={() => add(f)}>
                        {f.kind === "change" ? "Update the brief" : "Add to the brief"}
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="rounded-xl border border-gold-300/15 bg-black/15 p-3">
            <h4 className="text-sm font-semibold text-gold-200">A reply you can send</h4>
            <p className="mt-1.5 text-sm leading-relaxed text-ivory-100/80">{reply}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <CopyButton label="Copy reply" getText={() => reply} onCopied={announce} />
              <a className="btn-glass text-sm" href={`https://wa.me/?text=${encodeURIComponent(reply)}`} target="_blank" rel="noopener noreferrer">
                Send on WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
