"use client";

import { useEffect, useState } from "react";
import type { ChecklistRow, ProgressInfo } from "@/lib/session";
import { timeLeft } from "@/lib/session";

function toLocalInput(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function sinceText(ts: number, now: number): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s} seconds ago`;
  const m = Math.round(s / 60);
  return m === 1 ? "a minute ago" : `${m} minutes ago`;
}

/**
 * Live progress for one project: checkpoints (the checklist), a progress bar and a
 * countdown to the expected delivery. Owners tick checkpoints and set the date;
 * everyone else sees it update live.
 */
export function ProgressPanel({
  info,
  rows,
  noun,
  canEdit,
  live,
  lastSynced,
  onToggle,
  onSetDue,
}: {
  info: ProgressInfo;
  rows: ChecklistRow[];
  noun: string;
  canEdit: boolean;
  /** True when this page is following a saved project that someone else updates. */
  live: boolean;
  lastSynced: number | null;
  onToggle: (id: string, done: boolean) => void;
  onSetDue: (ts: number | null) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const complete = info.total > 0 && info.done === info.total;
  const left = info.dueAt ? timeLeft(info.dueAt, now) : null;
  const message = complete
    ? `All done. Your ${noun} is complete.`
    : info.dueAt && left
      ? `Sit tight: your ${noun} is coming in ${left}.`
      : info.dueAt
        ? `The expected date has passed. The ${noun} is ${info.percent}% done; a new date is coming soon.`
        : canEdit
          ? "Set an expected delivery date to show a countdown."
          : `Your ${noun} is in progress. The delivery date hasn’t been set yet.`;

  return (
    <section aria-labelledby="progress-h" className="glass reveal-lg mb-5 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="progress-h" className="font-display text-2xl font-semibold text-ivory-50">
            Project progress
          </h2>
          <p className="mt-0.5 text-[15px] text-gold-200" aria-live="polite">
            {message}
          </p>
        </div>
        {live && (
          <span className="flex items-center gap-2 rounded-full border border-gold-300/30 bg-white/5 px-3 py-1 text-xs text-ivory-100/80">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#5fa07d] opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#5fa07d]" />
            </span>
            Live{lastSynced ? `, updated ${sinceText(lastSynced, now)}` : ""}
          </span>
        )}
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={info.percent}
          aria-label="Checkpoints completed"
          className="h-4 flex-1 overflow-hidden rounded-full border border-gold-300/25 bg-mahogany-950/60 shadow-[inset_0_2px_4px_rgb(0_0_0/0.5)]"
        >
          <div
            className="h-full rounded-full bg-gradient-to-b from-gold-200 via-gold-400 to-gold-600 shadow-[inset_0_1px_0_rgb(255_250_235/0.8)] transition-[width] duration-700"
            style={{ width: `${info.percent}%` }}
          />
        </div>
        <p className="shrink-0 font-display text-3xl font-semibold text-ivory-50">{info.percent}%</p>
      </div>
      <p className="mt-1.5 text-sm text-ivory-100/70">
        {info.done} of {info.total} checkpoint{info.total === 1 ? "" : "s"} done
        {info.dueAt && (
          <>
            , expected by{" "}
            {new Date(info.dueAt).toLocaleString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </>
        )}
      </p>

      {canEdit && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor="due-at" className="text-sm text-ivory-100/80">
            Expected delivery
          </label>
          <input
            id="due-at"
            type="datetime-local"
            value={info.dueAt ? toLocalInput(info.dueAt) : ""}
            onChange={(e) => {
              const v = e.target.value;
              onSetDue(v ? new Date(v).getTime() : null);
            }}
            className="field-dark px-2.5 py-1.5 text-sm [color-scheme:dark]"
          />
          {info.dueAt && (
            <button type="button" onClick={() => onSetDue(null)} className="btn-glass px-3 py-1.5 text-xs">
              Clear date
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="checkpoints"
        className="focus-gold mt-3 text-sm font-semibold text-gold-300 hover:underline"
      >
        {open ? "Hide checkpoints" : canEdit ? "Tick off checkpoints" : "See checkpoints"}
      </button>
      {open && (
        <ul id="checkpoints" className="glass-soft mt-2 divide-y divide-gold-300/10 rounded-xl">
          {rows.length === 0 && <li className="px-3 py-2 text-sm text-ivory-100/60">No checkpoints yet.</li>}
          {rows.map((r) => (
            <li key={r.id} className="flex items-start gap-2.5 px-3 py-2">
              <input
                type="checkbox"
                checked={r.done}
                disabled={!canEdit}
                onChange={(e) => onToggle(r.id, e.target.checked)}
                aria-label={r.text}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#c9a04e]"
              />
              <span className={`text-sm ${r.done ? "text-ivory-100/45 line-through" : "text-ivory-100/90"}`}>{r.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
