"use client";

import { amountOf, budgetCheck, draftQuote, inr, linesFromScope, MAX_QUOTE_LINES, notIncluded, quoteAsText, totals, type Quote, type QuoteLine } from "@/lib/quote";
import type { ProjectType, ReviewItem } from "@/lib/types";
import { newId } from "@/lib/verify";
import { CopyButton, IconButton } from "./ui";

/** Quote builder. Lines come from the confirmed scope; every price is typed by the freelancer. */
export function QuoteTab({
  quote,
  items,
  projectType,
  title,
  onChange,
  onPrint,
  announce,
}: {
  quote: Quote | null;
  items: ReviewItem[];
  projectType: ProjectType;
  title: string;
  onChange: (q: Quote | null) => void;
  onPrint: () => void;
  announce: (msg: string) => void;
}) {
  const excluded = notIncluded(items, projectType);

  if (!quote) {
    const draft = draftQuote(items, projectType);
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-gold-300/15 bg-white/5 p-4 text-sm leading-relaxed text-ivory-100/80">
          <p>
            Turn the confirmed scope into a quote. BriefReady writes the lines from what the client confirmed;{" "}
            <strong className="font-semibold text-gold-200">you type every price</strong>. Anything still open is listed as not
            included, so it can’t creep in later.
          </p>
        </div>
        <button type="button" className="btn-gold text-sm" onClick={() => onChange(draft.lines.length ? draft : { ...draft, lines: [blank()] })}>
          {draft.lines.length ? `Start a quote from the brief (${draft.lines.length} line${draft.lines.length === 1 ? "" : "s"})` : "Start a quote"}
        </button>
        {!draft.lines.length && <p className="text-sm text-ivory-100/60">Nothing is confirmed yet, so the quote starts empty.</p>}
      </div>
    );
  }

  const t = totals(quote);
  const budget = budgetCheck(items, t.total);
  const fresh = linesFromScope(items, projectType, quote.lines);
  const set = (patch: Partial<Quote>) => onChange({ ...quote, ...patch });
  const setLine = (id: string, patch: Partial<QuoteLine>) =>
    set({ lines: quote.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ivory-100/75">Lines come from the confirmed scope. Prices are yours; nothing is guessed.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-gold text-sm" onClick={onPrint}>
            Print or save as PDF
          </button>
          <CopyButton label="Copy as text" getText={() => quoteAsText(quote, title, items, projectType)} onCopied={announce} />
        </div>
      </div>

      {fresh.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#5fa07d]/50 bg-[#3f7d5c]/20 px-3 py-2 text-sm text-[#d3f1df]">
          <span>
            {fresh.length} newly confirmed point{fresh.length === 1 ? " isn’t" : "s aren’t"} in the quote yet.
          </span>
          <button
            type="button"
            className="btn-glass px-3 py-1 text-sm"
            onClick={() => {
              set({ lines: [...quote.lines, ...fresh].slice(0, MAX_QUOTE_LINES) });
              announce(`${fresh.length} line${fresh.length === 1 ? "" : "s"} added from the brief.`);
            }}
          >
            Add {fresh.length === 1 ? "it" : "them"}
          </button>
        </div>
      )}

      <div className="paper overflow-x-auto rounded-2xl p-3 sm:p-5">
        <table className="w-full min-w-[520px] text-sm text-ink">
          <caption className="sr-only">Quote lines</caption>
          <thead>
            <tr className="border-b border-gold-600/30 text-left text-xs text-ink-soft">
              <th scope="col" className="py-2 pr-2 font-semibold">
                Item
              </th>
              <th scope="col" className="w-16 px-1 py-2 text-right font-semibold">
                Qty
              </th>
              <th scope="col" className="w-32 px-1 py-2 text-right font-semibold">
                Price each (₹)
              </th>
              <th scope="col" className="w-28 px-1 py-2 text-right font-semibold">
                Amount
              </th>
              <th scope="col" className="w-9">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {quote.lines.map((l, i) => (
              <tr key={l.id} className="border-b border-gold-600/15 align-top">
                <td className="py-1.5 pr-2">
                  <input
                    value={l.text}
                    onChange={(e) => setLine(l.id, { text: e.target.value.slice(0, 300) })}
                    aria-label={`Line ${i + 1}: item`}
                    placeholder="What you'll do"
                    className="field-paper w-full px-2 py-1.5"
                  />
                </td>
                <td className="px-1 py-1.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={Number.isFinite(l.qty) ? l.qty : 1}
                    onChange={(e) => setLine(l.id, { qty: Math.max(0, Math.min(100000, Number(e.target.value) || 0)) })}
                    aria-label={`Line ${i + 1}: quantity`}
                    className="field-paper w-full px-2 py-1.5 text-right"
                  />
                </td>
                <td className="px-1 py-1.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={l.rate ?? ""}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      setLine(l.id, { rate: v === "" ? null : Math.max(0, Math.min(1_000_000_000, Number(v) || 0)) });
                    }}
                    aria-label={`Line ${i + 1}: price each in rupees`}
                    placeholder="Your price"
                    className="field-paper w-full px-2 py-1.5 text-right"
                  />
                </td>
                <td className="px-1 py-2.5 text-right tabular-nums">{l.rate === null ? <span className="text-ink-soft">to add</span> : inr(amountOf(l))}</td>
                <td className="py-1">
                  <IconButton tone="light" label={`Remove line ${i + 1}`} onClick={() => set({ lines: quote.lines.filter((x) => x.id !== l.id) })}>
                    ✕
                  </IconButton>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="text-ink">
            <tr>
              <td colSpan={3} className="pt-3 text-right text-ink-soft">
                Subtotal
              </td>
              <td className="pt-3 text-right tabular-nums">{inr(t.subtotal)}</td>
              <td />
            </tr>
            {quote.gst && (
              <tr>
                <td colSpan={3} className="text-right text-ink-soft">
                  GST (18%)
                </td>
                <td className="text-right tabular-nums">{inr(t.gst)}</td>
                <td />
              </tr>
            )}
            <tr>
              <td colSpan={3} className="pt-1 text-right font-display text-xl font-semibold">
                Total
              </td>
              <td className="pt-1 text-right font-display text-xl font-semibold tabular-nums">{inr(t.total)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-ink text-sm"
            disabled={quote.lines.length >= MAX_QUOTE_LINES}
            onClick={() => set({ lines: [...quote.lines, blank()] })}
          >
            + Add a line
          </button>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={quote.gst} onChange={(e) => set({ gst: e.target.checked })} className="h-4 w-4 accent-[#9c7428]" />
            Add GST (18%)
          </label>
        </div>
      </div>

      <div className="space-y-2 text-sm" aria-live="polite">
        {t.unpriced > 0 && (
          <p className="text-ivory-100/75">
            {t.unpriced} line{t.unpriced === 1 ? " has" : "s have"} no price yet.
          </p>
        )}
        {budget.state === "over" && (
          <p className="rounded-lg border border-[#d58a2c]/45 bg-[#b86b12]/20 px-3 py-2 text-[#fde3b8]">
            This is {inr(budget.difference)} over the client’s budget ({budget.text.replace(/^Budget:\s*/i, "")}). Worth a word before you send it.
          </p>
        )}
        {budget.state === "within" && (
          <p className="rounded-lg border border-[#5fa07d]/50 bg-[#3f7d5c]/20 px-3 py-2 text-[#d3f1df]">
            {budget.difference === 0
              ? `Exactly the client’s budget (${budget.text.replace(/^Budget:\s*/i, "")})`
              : `Within the client’s budget (${budget.text.replace(/^Budget:\s*/i, "")}), with ${inr(budget.difference)} to spare`}
            {t.unpriced > 0 ? ", before the lines still without a price." : "."}
          </p>
        )}
      </div>

      {excluded.length > 0 && (
        <div className="rounded-xl border border-gold-300/15 bg-black/15 p-4 text-sm">
          <h3 className="font-semibold text-gold-200">Not included until agreed</h3>
          <p className="mt-1 text-ivory-100/75">{excluded.join(", ")}.</p>
          <p className="mt-1 text-xs text-ivory-100/55">This line goes on the quote, so anything still open can’t be assumed to be included.</p>
        </div>
      )}

      <div>
        <label htmlFor="quote-notes" className="mb-1 block text-sm font-semibold text-gold-200">
          Terms and notes
        </label>
        <textarea
          id="quote-notes"
          value={quote.notes}
          onChange={(e) => set({ notes: e.target.value.slice(0, 2000) })}
          rows={3}
          placeholder="For example: payment terms, how long the quote is valid, what happens with extra changes."
          className="field-dark w-full p-3 text-sm leading-relaxed"
        />
      </div>

      <button
        type="button"
        className="text-xs text-ivory-100/55 underline underline-offset-2 hover:text-gold-200"
        onClick={() => {
          onChange(null);
          announce("Quote cleared.");
        }}
      >
        Clear the quote and start again
      </button>
    </div>
  );
}

const blank = (): QuoteLine => ({ id: newId("ql"), text: "", qty: 1, rate: null, from: null });

/** The quote as a plain A4 sheet. */
export function QuoteSheet({ quote, items, projectType, title }: { quote: Quote; items: ReviewItem[]; projectType: ProjectType; title: string }) {
  const t = totals(quote);
  const excluded = notIncluded(items, projectType);
  const day = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  return (
    <>
      <header className="ps-head">
        <p className="ps-kicker">Quote</p>
        <h1>{title}</h1>
        <p className="ps-meta">{day}. Based on the scope the client confirmed.</p>
      </header>
      <table className="ps-lines">
        <thead>
          <tr>
            <th>Item</th>
            <th className="ps-num">Qty</th>
            <th className="ps-num">Price each</th>
            <th className="ps-num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {quote.lines
            .filter((l) => l.text.trim())
            .map((l) => (
              <tr key={l.id}>
                <td>{l.text}</td>
                <td className="ps-num">{l.qty}</td>
                <td className="ps-num">{l.rate === null ? "To follow" : inr(l.rate)}</td>
                <td className="ps-num">{l.rate === null ? "To follow" : inr(amountOf(l))}</td>
              </tr>
            ))}
          <tr className="ps-total">
            <td colSpan={3} className="ps-num">
              Subtotal
            </td>
            <td className="ps-num">{inr(t.subtotal)}</td>
          </tr>
          {quote.gst && (
            <tr className="ps-total">
              <td colSpan={3} className="ps-num">
                GST (18%)
              </td>
              <td className="ps-num">{inr(t.gst)}</td>
            </tr>
          )}
          <tr className="ps-total">
            <td colSpan={3} className="ps-num">
              Total
            </td>
            <td className="ps-num">{inr(t.total)}</td>
          </tr>
        </tbody>
      </table>
      {excluded.length > 0 && (
        <section>
          <h2>Not included until agreed</h2>
          <p>{excluded.join(", ")}.</p>
        </section>
      )}
      {quote.notes.trim() && (
        <section>
          <h2>Terms</h2>
          <p className="ps-note">{quote.notes.trim()}</p>
        </section>
      )}
      <p className="ps-foot">Prepared with BriefReady from the client’s confirmed brief.</p>
    </>
  );
}
