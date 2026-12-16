"use client";

import { useState } from "react";
import { googleCalendarUrl, icsFile } from "@/lib/calendar";
import type { BriefChange } from "@/lib/changes";
import { briefAsMarkdown, briefAsText, checklistAsText, questionsAsChat, questionsAsEmail, VISIBLE_QUESTIONS } from "@/lib/compose";
import { decisionFor, LANG_LABEL } from "@/lib/decisions";
import { LANGS, type Lang, type ProjectType } from "@/lib/types";
import type { BriefRow, ChecklistRow, QuestionRow } from "@/lib/session";
import { newId } from "@/lib/verify";
import { AutoTextarea, CopyButton, IconButton } from "./ui";

const STATUS = {
  confirmed: { text: "Confirmed", dot: "bg-[#3f7d5c]" },
  partial: { text: "Partly confirmed", dot: "bg-[#c07a1c]" },
  tbc: { text: "To be confirmed", dot: "bg-[#a3283a]" },
} as const;

export interface CalendarEvent {
  date: Date;
  title: string;
  details: string;
}

function downloadIcs(ev: CalendarEvent) {
  const blob = new Blob([icsFile(ev.title, ev.date, ev.details)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${ev.title.replace(/[^\p{L}\p{N} _.-]+/gu, " ").replace(/\s+/g, " ").trim() || "Delivery"}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const when = (t: number) =>
  new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const VIA: Record<BriefChange["via"], string> = {
  reply: "from the client’s reply",
  you: "by you",
  type: "project type switched",
};

export function BriefTab({
  rows,
  readOnly = false,
  request,
  onEdit,
  onReset,
  announce,
  onPrint,
  calendar,
  changes = [],
  onCheckScope,
}: {
  rows: BriefRow[];
  readOnly?: boolean;
  request: string;
  onEdit: (category: BriefRow["category"], value: string) => void;
  onReset: (category: BriefRow["category"]) => void;
  announce: (msg: string) => void;
  onPrint: () => void;
  calendar: CalendarEvent | null;
  changes?: BriefChange[];
  /** Opens the scope-change checker (editors only). */
  onCheckScope?: () => void;
}) {
  const confirmedCount = rows.filter((r) => r.status === "confirmed").length;
  const recent = [...changes].reverse();
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ivory-100/75">
          {confirmedCount} of {rows.length} decisions confirmed.{readOnly ? "" : " Click any line to edit it."}
        </p>
        <div className="flex flex-wrap gap-2">
          <CopyButton variant="gold" label="Copy brief" getText={() => briefAsText(rows, request)} onCopied={announce} />
          <button type="button" className="btn-glass text-sm" onClick={onPrint}>
            Print or save as PDF
          </button>
          <CopyButton label="Copy as Markdown" getText={() => briefAsMarkdown(rows, request)} onCopied={announce} />
        </div>
      </div>
      {calendar && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-gold-300/15 bg-white/5 px-3 py-2 text-sm text-ivory-100/80">
          <span>
            Delivery date:{" "}
            <strong className="font-semibold text-ivory-50">
              {calendar.date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
            </strong>
          </span>
          <a
            className="btn-glass px-3 py-1 text-sm"
            href={googleCalendarUrl(calendar.title, calendar.date, calendar.details)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Add to Google Calendar
          </a>
          <button type="button" className="btn-glass px-3 py-1 text-sm" onClick={() => downloadIcs(calendar)}>
            Download for Apple or Outlook (.ics)
          </button>
        </div>
      )}

      <article className="paper rounded-2xl px-4 py-5 sm:px-7 sm:py-7">
        <header className="mb-4 border-b border-gold-600/30 pb-3">
          <h3 className="font-display text-3xl font-semibold text-ink">Project brief</h3>
          <p className="mt-0.5 text-sm text-ink-soft">Draft. Confirmed details only; everything else is marked “To be confirmed”.</p>
        </header>
        <dl className="divide-y divide-gold-600/15">
          {rows.map((r) => (
            <div key={r.category} className="grid gap-1 py-2 sm:grid-cols-[180px_1fr] sm:gap-4">
              <dt className="flex items-start gap-2 pt-1.5 text-sm font-semibold text-ink-soft">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${STATUS[r.status].dot}`} aria-hidden="true" />
                <span>
                  {r.label}
                  <span className="sr-only"> ({STATUS[r.status].text})</span>
                </span>
              </dt>
              <dd>
                <AutoTextarea
                  tone="light"
                  readOnly={readOnly}
                  value={r.value}
                  ariaLabel={`${r.label} in the brief`}
                  onChange={(v) => onEdit(r.category, v)}
                  className={r.value.startsWith("To be confirmed") ? "text-[#87192b]" : "text-ink"}
                />
                {r.edited && !readOnly && (
                  <button
                    type="button"
                    onClick={() => onReset(r.category)}
                    className="ml-2 text-xs font-semibold text-gold-700 underline-offset-2 hover:underline"
                  >
                    Edited by you. Reset
                  </button>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <footer className="mt-5">
          <h4 className="mb-1.5 text-sm font-semibold text-ink-soft">Original request</h4>
          <blockquote className="whitespace-pre-wrap border-l-2 border-gold-500 pl-4 font-display text-lg italic leading-relaxed text-ink">
            “{request}”
          </blockquote>
        </footer>
      </article>

      {onCheckScope && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold-300/15 bg-white/5 px-4 py-3 text-sm text-ivory-100/80">
          <span>Client asking for something more? Check their new message against this brief.</span>
          <button type="button" className="btn-glass px-3 py-1.5 text-sm" onClick={onCheckScope}>
            Check a new message
          </button>
        </div>
      )}

      <section aria-labelledby="changes-h" className="mt-5">
        <h3 id="changes-h" className="mb-2 font-display text-2xl font-semibold text-ivory-50">
          What changed
        </h3>
        {recent.length === 0 ? (
          <p className="text-sm text-ivory-100/60">
            Nothing yet. When a client’s answer is accepted or a point is edited, the change shows here with what it was before.
          </p>
        ) : (
          <ol className="space-y-2">
            {recent.slice(0, 30).map((c, i) => (
              <li key={`${c.at}-${i}`} className="rounded-xl border border-gold-300/15 bg-black/15 px-3 py-2 text-sm">
                <p className="text-xs text-ivory-100/55">
                  {when(c.at)}, {VIA[c.via]}
                </p>
                <p className="mt-0.5 font-semibold text-ivory-50">{c.label}</p>
                <p className="mt-0.5 text-ivory-100/80">
                  <span className="text-ivory-100/50 line-through decoration-ivory-100/40">{c.from}</span>
                  <span aria-hidden="true"> → </span>
                  <span className="sr-only"> changed to </span>
                  <span>{c.to}</span>
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export function ChecklistTab({
  rows,
  readOnly = false,
  onToggle,
  onEdit,
  onRemove,
  onAdd,
  announce,
}: {
  rows: ChecklistRow[];
  readOnly?: boolean;
  onToggle: (id: string, done: boolean) => void;
  onEdit: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onAdd: (entry: { id: string; kind: "deliver" | "confirm"; text: string }) => void;
  announce: (msg: string) => void;
}) {
  const [newText, setNewText] = useState("");
  const [newKind, setNewKind] = useState<"deliver" | "confirm">("deliver");
  const groups = [
    { kind: "deliver" as const, title: "Deliverables", note: "confirmed by the client", empty: "Nothing is confirmed yet." },
    { kind: "confirm" as const, title: "Confirm before starting", note: "still open", empty: "Nothing left to confirm." },
  ];
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ivory-100/75">
          {readOnly ? "What to deliver, and what to confirm first." : "Tick items off as you go. Click any line to edit it."}
        </p>
        <CopyButton variant="gold" label="Copy checklist" getText={() => checklistAsText(rows)} onCopied={announce} />
      </div>
      <div className="space-y-5">
        {groups.map((g) => {
          const list = rows.filter((r) => r.kind === g.kind);
          return (
            <section key={g.kind}>
              <h3 className="mb-2 font-display text-xl font-semibold text-ivory-50">
                {g.title} <span className="font-sans text-xs font-medium text-ivory-100/50">{g.note}</span>
              </h3>
              {list.length ? (
                <ul className="glass-soft divide-y divide-gold-300/10 rounded-xl">
                  {list.map((r) => (
                    <li key={r.id} className="flex items-start gap-2 px-3 py-1.5">
                      <input
                        type="checkbox"
                        checked={r.done}
                        disabled={readOnly}
                        onChange={(e) => onToggle(r.id, e.target.checked)}
                        aria-label={`Done: ${r.text}`}
                        className="mt-2 h-4 w-4 shrink-0 accent-[#c9a04e]"
                      />
                      <AutoTextarea
                        readOnly={readOnly}
                        value={r.text}
                        ariaLabel="Checklist item"
                        onChange={(v) => onEdit(r.id, v)}
                        className={r.done ? "text-ivory-100/40 line-through" : ""}
                      />
                      {!readOnly && (
                        <IconButton label="Remove item" onClick={() => onRemove(r.id)}>
                          ✕
                        </IconButton>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-gold-300/20 p-3 text-sm text-ivory-100/55">{g.empty}</p>
              )}
            </section>
          );
        })}
      </div>
      <form
        hidden={readOnly}
        className="mt-5 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newText.trim()) return;
          onAdd({ id: newId("c"), kind: newKind, text: newText.trim() });
          setNewText("");
        }}
      >
        <select
          value={newKind}
          onChange={(e) => setNewKind(e.target.value as "deliver" | "confirm")}
          aria-label="Section"
          className="field-dark px-2 py-2 text-sm"
        >
          <option value="deliver">Deliverable</option>
          <option value="confirm">To confirm</option>
        </select>
        <input
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Add a checklist item"
          aria-label="New checklist item"
          className="field-dark min-w-0 flex-1 px-2.5 py-2 text-sm"
        />
        <button type="submit" className="btn-glass px-4 py-2 text-sm">
          Add item
        </button>
      </form>
    </div>
  );
}

export function QuestionsTab({
  rows,
  projectType,
  lang,
  clientLang,
  onLang,
  readOnly = false,
  onEdit,
  onRemove,
  onMove,
  onAdd,
  announce,
  onGetAnswers,
}: {
  rows: QuestionRow[];
  projectType: ProjectType;
  lang: Lang;
  /** The language the client wrote in. */
  clientLang: Lang;
  onLang: (lang: Lang) => void;
  readOnly?: boolean;
  onEdit: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onAdd: (text: string) => void;
  announce: (msg: string) => void;
  /** Opens the Replies tab (editors only). */
  onGetAnswers?: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [newText, setNewText] = useState("");
  const shown = showAll ? rows : rows.slice(0, VISIBLE_QUESTIONS);
  const hidden = rows.length - shown.length;
  const texts = () => shown.map((r) => r.text.trim()).filter(Boolean);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ivory-100/75">Ranked by impact on scope, price and timeline. Edit freely, then copy.</p>
        <div className="flex flex-wrap gap-2">
          <CopyButton variant="gold" label="Copy as email" getText={() => questionsAsEmail(texts(), lang)} onCopied={announce} />
          <CopyButton label="Copy as chat message" getText={() => questionsAsChat(texts(), lang)} onCopied={announce} />
          {onGetAnswers && rows.length > 0 && (
            <button type="button" className="btn-glass text-sm" onClick={onGetAnswers}>
              Send as answer link
            </button>
          )}
        </div>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div role="radiogroup" aria-label="Language of the questions" className="seg">
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={lang === l}
              onClick={() => onLang(l)}
              className={`seg-item ${lang === l ? "seg-on" : ""}`}
            >
              {LANG_LABEL[l]}
            </button>
          ))}
        </div>
        <p className="text-xs text-ivory-100/55">
          {clientLang === "en"
            ? "The client wrote in English."
            : `The client wrote in ${LANG_LABEL[clientLang]}, so the questions start in it.`}
          {lang !== "en" && " The English version is shown under each one for you."}
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gold-300/20 p-3 text-sm text-ivory-100/55">
          No open questions. Every decision is confirmed.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {shown.map((q, i) => (
            <li key={q.id} className="glass-soft flex items-start gap-2 rounded-xl px-2 py-2">
              <span className="w-8 shrink-0 pt-0.5 text-right font-display text-2xl font-semibold leading-none text-gold-300">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <AutoTextarea
                  readOnly={readOnly}
                  value={q.text}
                  ariaLabel={`Question ${i + 1}`}
                  onChange={(v) => onEdit(q.id, v)}
                  className="text-[15px]"
                  lang={lang === "hi" ? "hi" : lang === "hinglish" ? "hi-Latn" : "en"}
                />
                {q.english && <p className="px-2 pb-1 text-[13px] italic text-ivory-100/60">{q.english}</p>}
                <p className="px-2 text-xs text-ivory-100/50">
                  {q.category ? decisionFor(q.category, projectType).label : "Your question"}
                  {q.kind === "unclear" && ", clarifies vague wording"}
                  {q.kind === "missing" && ", not mentioned"}
                  {q.edited && ", edited"}
                </p>
              </div>
              {!readOnly && (
              <div className="flex shrink-0 flex-col sm:flex-row">
                <IconButton label="Move up" onClick={() => onMove(q.id, -1)} disabled={i === 0}>
                  ↑
                </IconButton>
                <IconButton label="Move down" onClick={() => onMove(q.id, 1)} disabled={i === rows.length - 1}>
                  ↓
                </IconButton>
                <IconButton label="Remove question" onClick={() => onRemove(q.id)}>
                  ✕
                </IconButton>
              </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {rows.length > VISIBLE_QUESTIONS && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="focus-gold mt-3 text-sm font-semibold text-gold-300 hover:underline"
          aria-expanded={showAll}
        >
          {showAll ? "Show only the top 7" : `Show ${hidden} more question${hidden === 1 ? "" : "s"}`}
        </button>
      )}
      <form
        hidden={readOnly}
        className="mt-5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newText.trim()) return;
          onAdd(newText.trim());
          setNewText("");
          setShowAll(true);
        }}
      >
        <input
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Add your own question"
          aria-label="New question"
          className="field-dark min-w-0 flex-1 px-2.5 py-2 text-sm"
        />
        <button type="submit" className="btn-glass px-4 py-2 text-sm">
          Add question
        </button>
      </form>
    </div>
  );
}
