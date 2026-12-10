"use client";

import { useEffect, useRef, useState } from "react";
import { DECISIONS, DECISION_BY_ID } from "@/lib/decisions";
import { newId } from "@/lib/verify";
import type { CategoryId, Label, ReviewItem } from "@/lib/types";
import { IconButton, LabelBadge } from "./ui";

const GROUPS: { label: Label; help: string }[] = [
  { label: "confirmed", help: "Stated clearly by the client. Only these go into the brief." },
  { label: "unclear", help: "Mentioned, but vague or open to interpretation." },
  { label: "missing", help: "Not mentioned at all. These need the client’s answer." },
];

interface EditState {
  id: string;
  draft: string;
}

function ItemCard({
  item,
  selected,
  readOnly,
  edit,
  setEdit,
  onSelect,
  onChange,
  onRemove,
}: {
  item: ReviewItem;
  selected: boolean;
  readOnly: boolean;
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
      className={`glass-soft rounded-xl p-3.5 transition-[box-shadow,transform] duration-150 hover:-translate-y-px ${
        selected ? "shadow-[0_0_0_2px_rgb(232_201_122/0.75),0_12px_30px_-12px_rgb(0_0_0/0.7)]" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <LabelBadge label={item.label} />
          {item.edited && <span className="rounded-full bg-gold-500/15 px-2 py-0.5 text-xs font-medium text-gold-200">Edited by you</span>}
          {item.source === "user" && !item.edited && (
            <span className="rounded-full bg-gold-500/15 px-2 py-0.5 text-xs font-medium text-gold-200">Added by you</span>
          )}
        </div>
        {!readOnly && (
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
            className="field-dark py-1 pl-2 pr-6 text-xs"
          >
            <option value="confirmed">Confirmed</option>
            <option value="unclear">Unclear</option>
            <option value="missing">Missing</option>
          </select>
          <IconButton label="Edit wording" onClick={() => setEdit(editing ? null : { id: item.id, draft: item.statement })}>
            ✎
          </IconButton>
          <IconButton label="Remove this point" onClick={onRemove}>
            ✕
          </IconButton>
        </div>
        )}
      </div>
      <div className="mt-2.5">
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
              className="field-dark min-w-0 flex-1 px-2.5 py-1.5 text-sm"
            />
            <button type="submit" className="btn-gold px-3 py-1 text-sm">
              Save
            </button>
          </form>
        ) : (
          <p className="text-[15px] font-semibold text-ivory-50">{item.statement}</p>
        )}
        {showCategory && <p className="mt-0.5 text-xs text-ivory-100/55">{DECISION_BY_ID[item.category].label}</p>}
        {item.quote && (
          <button
            type="button"
            onClick={onSelect}
            className="focus-gold mt-2 block max-w-full rounded text-left text-ivory-100/90 hover:text-gold-200"
          >
            <span className="font-display text-lg italic leading-snug">“{item.quote}”</span>
            <span className="ml-2 whitespace-nowrap text-xs font-semibold text-gold-300">Show in request</span>
          </button>
        )}
        <p className="mt-1 text-xs text-ivory-100/55">{item.reason}</p>
        {item.label !== "confirmed" && item.question && (
          <p className="mt-2 rounded-lg border border-gold-300/15 bg-mahogany-950/40 px-2.5 py-1.5 text-[13px] text-ivory-100/85">
            <span className="font-semibold text-gold-300">Ask: </span>
            {item.question}
          </p>
        )}
      </div>
    </li>
  );
}

/** A compact glass tile for a decision the client didn’t mention. Shown three to a row. */
function MissingTile({
  item,
  readOnly,
  edit,
  setEdit,
  onChange,
  onRemove,
}: {
  item: ReviewItem;
  readOnly: boolean;
  edit: EditState | null;
  setEdit: (e: EditState | null) => void;
  onChange: (patch: Partial<ReviewItem>) => void;
  onRemove: () => void;
}) {
  const editing = edit?.id === item.id;
  return (
    <li className="glass relative flex flex-col overflow-hidden rounded-xl p-3 transition-transform duration-150 hover:-translate-y-0.5">
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#c94b5d]/80 via-[#e08a96]/60 to-transparent"
      />
      <div className="flex items-start justify-between gap-2">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onChange({ statement: edit.draft.trim() || item.statement, edited: true });
              setEdit(null);
            }}
            className="flex min-w-0 flex-1 gap-1.5"
          >
            <input
              autoFocus
              value={edit.draft}
              onChange={(e) => setEdit({ id: item.id, draft: e.target.value })}
              placeholder="What did the client say?"
              aria-label="Edit this point"
              className="field-dark min-w-0 flex-1 px-2 py-1 text-sm"
            />
            <button type="submit" className="btn-gold px-2.5 py-1 text-xs">
              Save
            </button>
          </form>
        ) : (
          <p className="text-[15px] font-semibold leading-snug text-ivory-50">
            <span className="sr-only">Missing: </span>
            {item.statement}
          </p>
        )}
        {!readOnly && !editing && (
          <div className="-mr-1 -mt-1 flex shrink-0">
            <IconButton label="Edit wording" onClick={() => setEdit({ id: item.id, draft: item.statement })}>
              ✎
            </IconButton>
            <IconButton label="Remove this point" onClick={onRemove}>
              ✕
            </IconButton>
          </div>
        )}
      </div>
      {item.edited && <p className="mt-1 text-xs font-medium text-gold-200">Edited by you</p>}
      {item.question && (
        <p className="mt-2 flex-1 text-[13px] leading-snug text-ivory-100/80">
          <span className="font-semibold text-gold-300">Ask: </span>
          {item.question}
        </p>
      )}
      {!readOnly && (
        <select
          value={item.label}
          onChange={(e) => {
            const next = e.target.value as Label;
            onChange({ label: next, edited: true, reason: "Label changed by you." });
            // A missing point has no wording yet, so ask for it straight away.
            if (next !== "missing") setEdit({ id: item.id, draft: "" });
          }}
          aria-label="Change label"
          className="field-dark mt-3 w-full py-1 pl-2 pr-6 text-xs"
        >
          <option value="missing">Missing</option>
          <option value="unclear">Mark as unclear</option>
          <option value="confirmed">Mark as confirmed</option>
        </select>
      )}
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
        className="focus-gold w-full rounded-xl border border-dashed border-gold-300/30 py-2.5 text-sm font-semibold text-ivory-100/70 hover:border-gold-300/60 hover:text-gold-200"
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
      className="glass-soft space-y-2 rounded-xl p-3.5"
    >
      <div className="flex flex-wrap gap-2">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as CategoryId)}
          aria-label="Decision"
          className="field-dark px-2 py-1.5 text-sm"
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
          className="field-dark px-2 py-1.5 text-sm"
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
        className="field-dark w-full px-2.5 py-2 text-sm"
      />
      <div className="flex gap-2">
        <button type="submit" className="btn-gold px-3.5 py-1.5 text-sm">
          Add point
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-glass px-3 py-1.5 text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}

export function ReviewTab({
  items,
  readOnly = false,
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
  readOnly?: boolean;
}) {
  const [edit, setEdit] = useState<EditState | null>(null);
  return (
    <div className="space-y-6">
      {GROUPS.map((g) => {
        const list = items.filter((i) => i.label === g.label);
        return (
          <section key={g.label} aria-labelledby={`grp-${g.label}`}>
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 id={`grp-${g.label}`} className="flex items-center gap-2">
                <LabelBadge label={g.label} />
                <span className="font-display text-xl font-semibold text-ivory-50">{list.length}</span>
              </h3>
              <p className="text-xs text-ivory-100/55">{g.help}</p>
            </div>
            {list.length && g.label === "missing" ? (
              <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((it) => (
                  <MissingTile
                    key={it.id}
                    item={it}
                    readOnly={readOnly}
                    edit={edit}
                    setEdit={setEdit}
                    onChange={(p) => onChangeItem(it.id, p)}
                    onRemove={() => onRemoveItem(it.id)}
                  />
                ))}
              </ul>
            ) : list.length ? (
              <ul className="space-y-2.5">
                {list.map((it) => (
                  <ItemCard
                    key={it.id}
                    item={it}
                    selected={it.id === selectedId}
                    readOnly={readOnly}
                    edit={edit}
                    setEdit={setEdit}
                    onSelect={() => onSelect(it.id)}
                    onChange={(p) => onChangeItem(it.id, p)}
                    onRemove={() => onRemoveItem(it.id)}
                  />
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-gold-300/20 p-3 text-sm text-ivory-100/55">None.</p>
            )}
          </section>
        );
      })}
      {!readOnly && <AddItemForm onAdd={onAddItem} />}
    </div>
  );
}
