"use client";

import { useEffect, useRef, useState } from "react";
import { DECISIONS, DECISION_BY_ID } from "@/lib/decisions";
import { newId } from "@/lib/verify";
import type { CategoryId, Label, ReviewItem } from "@/lib/types";
import { IconButton, LabelBadge } from "./ui";

const GROUPS: { label: Label; title: string; help: string }[] = [
  { label: "confirmed", title: "Confirmed", help: "Stated clearly by the client. Only these go into the brief." },
  { label: "unclear", title: "Unclear", help: "Mentioned, but vague or open to interpretation." },
  { label: "missing", title: "Missing", help: "Not mentioned at all. These need the client’s answer." },
];

interface EditState {
  id: string;
  draft: string;
}

function ItemCard({
  item,
  selected,
  edit,
  setEdit,
  onSelect,
  onChange,
  onRemove,
}: {
  item: ReviewItem;
  selected: boolean;
  /** Editing state lives in the parent so it survives the card moving between groups. */
  edit: EditState | null;
  setEdit: (e: EditState | null) => void;
  onSelect: () => void;
  onChange: (patch: Partial<ReviewItem>) => void;
  onRemove: () => void;
}) {
  const editing = edit?.id === item.id;
  const draft = editing ? edit.draft : item.statement;
  const setDraft = (v: string) => setEdit({ id: item.id, draft: v });
  const ref = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (selected || editing) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected, editing]);

  const showCategory = item.statement !== DECISION_BY_ID[item.category].label;
  return (
    <li
      ref={ref}
      className={`rounded-lg border bg-white p-3 transition ${selected ? "border-indigo-400 ring-2 ring-indigo-100" : "border-slate-200"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <LabelBadge label={item.label} />
          {item.edited && <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700">Edited by you</span>}
          {item.source === "user" && !item.edited && (
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700">Added by you</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <select
            value={item.label}
            onChange={(e) => {
              const next = e.target.value as Label;
              onChange({ label: next, edited: true, reason: "Label changed by you." });
              // A missing point has no wording yet, so ask for it straight away.
              if (item.label === "missing" && next !== "missing") setEdit({ id: item.id, draft: "" });
            }}
            aria-label="Change label"
            className="rounded-md border border-slate-200 bg-white py-1 pl-1.5 pr-6 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="confirmed">Confirmed</option>
            <option value="unclear">Unclear</option>
            <option value="missing">Missing</option>
          </select>
          <IconButton
            label="Edit wording"
            onClick={() => setEdit(editing ? null : { id: item.id, draft: item.statement })}
          >
            ✎
          </IconButton>
          <IconButton label="Remove this point" onClick={onRemove}>
            ✕
          </IconButton>
        </div>
      </div>
      <div className="mt-2">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onChange({ statement: draft.trim() || item.statement, edited: true });
              setEdit(null);
            }}
            className="flex gap-2"
          >
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="What did the client confirm?"
              aria-label="Edit this point"
              className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            <button type="submit" className="rounded-md bg-indigo-700 px-2.5 text-sm font-semibold text-white">
              Save
            </button>
          </form>
        ) : (
          <p className="text-sm font-semibold text-slate-900">{item.statement}</p>
        )}
        {showCategory && <p className="mt-0.5 text-xs text-slate-500">{DECISION_BY_ID[item.category].label}</p>}
        {item.quote && (
          <button
            type="button"
            onClick={onSelect}
            className="mt-1.5 block max-w-full rounded text-left text-sm text-slate-700 hover:text-indigo-800 focus-visible:outline-2 focus-visible:outline-indigo-700"
          >
            <span className="text-slate-400">Client wrote: </span>
            <span className="italic">“{item.quote}”</span>
            <span className="ml-1.5 whitespace-nowrap text-xs font-medium text-indigo-700">Show in request ↗</span>
          </button>
        )}
        <p className="mt-1 text-xs text-slate-500">{item.reason}</p>
        {item.label !== "confirmed" && item.question && (
          <p className="mt-1.5 rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-700">
            <span className="font-semibold text-indigo-800">Ask: </span>
            {item.question}
          </p>
        )}
      </div>
    </li>
  );
}

function AddItemForm({ onAdd }: { onAdd: (item: ReviewItem) => void }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<CategoryId>("features");
  const [label, setLabel] = useState<Label>("confirmed");
  const [statement, setStatement] = useState("");
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-lg border border-dashed border-slate-300 py-2 text-sm font-medium text-slate-600 hover:border-indigo-400 hover:text-indigo-700"
      >
        + Add a point yourself
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!statement.trim()) return;
        onAdd({
          id: newId("u"),
          category,
          label,
          statement: statement.trim(),
          quote: null,
          span: null,
          reason: "Added by you.",
          question: label === "confirmed" ? "" : DECISION_BY_ID[category].missingQuestion,
          source: "user",
          edited: false,
        });
        setStatement("");
        setOpen(false);
      }}
      className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
    >
      <div className="flex flex-wrap gap-2">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as CategoryId)}
          aria-label="Decision"
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
        >
          {DECISIONS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
        <select
          value={label}
          onChange={(e) => setLabel(e.target.value as Label)}
          aria-label="Label"
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
        >
          <option value="confirmed">Confirmed</option>
          <option value="unclear">Unclear</option>
          <option value="missing">Missing</option>
        </select>
      </div>
      <input
        autoFocus
        value={statement}
        onChange={(e) => setStatement(e.target.value)}
        placeholder="For example: Client confirmed 5 pages on a call"
        aria-label="New point"
        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
      />
      <div className="flex gap-2">
        <button type="submit" className="rounded-md bg-indigo-700 px-3 py-1.5 text-sm font-semibold text-white">
          Add
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-md px-3 py-1.5 text-sm text-slate-600">
          Cancel
        </button>
      </div>
    </form>
  );
}

export function ReviewTab({
  items,
  selectedId,
  onSelect,
  onChangeItem,
  onRemoveItem,
  onAddItem,
}: {
  items: ReviewItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onChangeItem: (id: string, patch: Partial<ReviewItem>) => void;
  onRemoveItem: (id: string) => void;
  onAddItem: (item: ReviewItem) => void;
}) {
  const [edit, setEdit] = useState<EditState | null>(null);
  return (
    <div className="space-y-5">
      {GROUPS.map((g) => {
        const list = items.filter((i) => i.label === g.label);
        return (
          <section key={g.label} aria-labelledby={`grp-${g.label}`}>
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h3 id={`grp-${g.label}`} className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <LabelBadge label={g.label} />
                <span>{list.length}</span>
              </h3>
              <p className="text-right text-xs text-slate-500">{g.help}</p>
            </div>
            {list.length ? (
              <ul className="space-y-2">
                {list.map((it) => (
                  <ItemCard
                    key={it.id}
                    item={it}
                    selected={it.id === selectedId}
                    edit={edit}
                    setEdit={setEdit}
                    onSelect={() => onSelect(it.id)}
                    onChange={(p) => onChangeItem(it.id, p)}
                    onRemove={() => onRemoveItem(it.id)}
                  />
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 p-3 text-sm text-slate-500">None.</p>
            )}
          </section>
        );
      })}
      <AddItemForm onAdd={onAddItem} />
    </div>
  );
}
