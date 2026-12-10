"use client";

import { useState } from "react";
import { briefAsMarkdown, briefAsText, checklistAsText, questionsAsChat, questionsAsEmail, VISIBLE_QUESTIONS } from "@/lib/compose";
import { DECISION_BY_ID } from "@/lib/decisions";
import type { BriefRow, ChecklistRow, QuestionRow } from "@/lib/session";
import { newId } from "@/lib/verify";
import { AutoTextarea, CopyButton, IconButton } from "./ui";

const STATUS = {
  confirmed: { text: "Confirmed", cls: "bg-emerald-500" },
  partial: { text: "Partly confirmed", cls: "bg-amber-500" },
  tbc: { text: "To be confirmed", cls: "bg-rose-500" },
} as const;

export function BriefTab({
  rows,
  request,
  onEdit,
  onReset,
  announce,
}: {
  rows: BriefRow[];
  request: string;
  onEdit: (category: BriefRow["category"], value: string) => void;
  onReset: (category: BriefRow["category"]) => void;
  announce: (msg: string) => void;
}) {
  const confirmedCount = rows.filter((r) => r.status === "confirmed").length;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {confirmedCount} of {rows.length} decisions confirmed. Everything else says <b>To be confirmed</b>. Click any line to
          edit it.
        </p>
        <div className="flex gap-2">
          <CopyButton primary label="Copy brief" getText={() => briefAsText(rows, request)} onCopied={announce} />
          <CopyButton label="Copy as Markdown" getText={() => briefAsMarkdown(rows, request)} onCopied={announce} />
        </div>
      </div>
      <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
        {rows.map((r) => (
          <div key={r.category} className="grid gap-1 px-3 py-2 sm:grid-cols-[170px_1fr] sm:gap-3">
            <dt className="flex items-start gap-2 pt-1 text-sm font-medium text-slate-600">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${STATUS[r.status].cls}`} aria-hidden="true" />
              <span>
                {r.label}
                <span className="sr-only"> ({STATUS[r.status].text})</span>
              </span>
            </dt>
            <dd>
              <AutoTextarea
                value={r.value}
                ariaLabel={`${r.label} in the brief`}
                onChange={(v) => onEdit(r.category, v)}
                className={r.value.startsWith("To be confirmed") ? "text-rose-800" : ""}
              />
              {r.edited && (
                <button
                  type="button"
                  onClick={() => onReset(r.category)}
                  className="ml-2 text-xs font-medium text-indigo-700 hover:underline"
                >
                  Edited by you · Reset
                </button>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4">
        <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Original request (quoted in the brief)</h3>
        <blockquote className="whitespace-pre-wrap rounded-lg border-l-4 border-indigo-300 bg-slate-50 px-3 py-2 text-sm italic text-slate-700">
          “{request}”
        </blockquote>
      </div>
    </div>
  );
}

export function ChecklistTab({
  rows,
  onToggle,
  onEdit,
  onRemove,
  onAdd,
  announce,
}: {
  rows: ChecklistRow[];
  onToggle: (id: string, done: boolean) => void;
  onEdit: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onAdd: (entry: { id: string; kind: "deliver" | "confirm"; text: string }) => void;
  announce: (msg: string) => void;
}) {
  const [newText, setNewText] = useState("");
  const [newKind, setNewKind] = useState<"deliver" | "confirm">("deliver");
  const groups = [
    { kind: "deliver" as const, title: "Deliverables (confirmed)", empty: "Nothing is confirmed yet." },
    { kind: "confirm" as const, title: "Confirm with the client before starting", empty: "Nothing left to confirm." },
  ];
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">Tick items off as you go. Click any line to edit it.</p>
        <CopyButton primary label="Copy checklist" getText={() => checklistAsText(rows)} onCopied={announce} />
      </div>
      <div className="space-y-4">
        {groups.map((g) => {
          const list = rows.filter((r) => r.kind === g.kind);
          return (
            <section key={g.kind}>
              <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">{g.title}</h3>
              {list.length ? (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                  {list.map((r) => (
                    <li key={r.id} className="flex items-start gap-2 px-3 py-1.5">
                      <input
                        type="checkbox"
                        checked={r.done}
                        onChange={(e) => onToggle(r.id, e.target.checked)}
                        aria-label={`Done: ${r.text}`}
                        className="mt-2 h-4 w-4 shrink-0 accent-indigo-700"
                      />
                      <AutoTextarea
                        value={r.text}
                        ariaLabel="Checklist item"
                        onChange={(v) => onEdit(r.id, v)}
                        className={r.done ? "text-slate-400 line-through" : ""}
                      />
                      <IconButton label="Remove item" onClick={() => onRemove(r.id)}>
                        ✕
                      </IconButton>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg border border-dashed border-slate-200 p-3 text-sm text-slate-500">{g.empty}</p>
              )}
            </section>
          );
        })}
      </div>
      <form
        className="mt-4 flex flex-wrap gap-2"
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
          className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
        >
          <option value="deliver">Deliverable</option>
          <option value="confirm">To confirm</option>
        </select>
        <input
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Add a checklist item"
          aria-label="New checklist item"
          className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        />
        <button type="submit" className="rounded-md bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white">
          Add
        </button>
      </form>
    </div>
  );
}

export function QuestionsTab({
  rows,
  onEdit,
  onRemove,
  onMove,
  onAdd,
  announce,
}: {
  rows: QuestionRow[];
  onEdit: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onAdd: (text: string) => void;
  announce: (msg: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [newText, setNewText] = useState("");
  const shown = showAll ? rows : rows.slice(0, VISIBLE_QUESTIONS);
  const hidden = rows.length - shown.length;
  const texts = () => shown.map((r) => r.text.trim()).filter(Boolean);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          Ranked by impact on scope, price and timeline. Edit freely, then copy the ones shown.
        </p>
        <div className="flex gap-2">
          <CopyButton primary label="Copy as email" getText={() => questionsAsEmail(texts())} onCopied={announce} />
          <CopyButton label="Copy as chat message" getText={() => questionsAsChat(texts())} onCopied={announce} />
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 p-3 text-sm text-slate-500">
          No open questions. Every decision is confirmed.
        </p>
      ) : (
        <ol className="space-y-2">
          {shown.map((q, i) => (
            <li key={q.id} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
              <span className="mt-1 w-6 shrink-0 text-right text-sm font-bold text-indigo-700">{i + 1}.</span>
              <div className="min-w-0 flex-1">
                <AutoTextarea value={q.text} ariaLabel={`Question ${i + 1}`} onChange={(v) => onEdit(q.id, v)} />
                <p className="px-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {q.category ? DECISION_BY_ID[q.category].label : "Your question"}
                  {q.kind === "unclear" && " · clarifies vague wording"}
                  {q.kind === "missing" && " · not mentioned"}
                  {q.edited && " · edited"}
                </p>
              </div>
              <div className="flex shrink-0">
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
            </li>
          ))}
        </ol>
      )}
      {(hidden > 0 || showAll) && rows.length > VISIBLE_QUESTIONS && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-2 text-sm font-medium text-indigo-700 hover:underline"
          aria-expanded={showAll}
        >
          {showAll ? "Show only the top 7" : `Show ${hidden} more question${hidden === 1 ? "" : "s"}`}
        </button>
      )}
      <form
        className="mt-4 flex gap-2"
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
          className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        />
        <button type="submit" className="rounded-md bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white">
          Add
        </button>
      </form>
    </div>
  );
}
