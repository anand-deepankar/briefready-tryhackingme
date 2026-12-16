"use client";

import { createPortal } from "react-dom";
import { titleFor } from "@/lib/history";
import type { BriefRow, ChecklistRow, QuestionRow, Session } from "@/lib/session";

export type PrintKind = "brief" | "quote";

/**
 * Prints one document cleanly: the page's own layout is hidden and a plain A4 sheet is
 * shown instead (see the print rules in globals.css). The browser's print dialog has
 * "Save as PDF", so this is also the download. Ctrl+P on the results screen prints the brief.
 */
export function printDocument(kind: PrintKind, title: string) {
  const html = document.documentElement;
  const previousTitle = document.title;
  html.dataset.print = kind;
  // Browsers use the page title as the PDF's file name.
  document.title = title.replace(/[^\p{L}\p{N} _.-]+/gu, " ").replace(/\s+/g, " ").trim();
  const done = () => {
    delete html.dataset.print;
    document.title = previousTitle;
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  // Let the browser lay out the sheet before the dialog opens.
  requestAnimationFrame(() => {
    window.print();
    // Some browsers don't fire afterprint; tidy up after the dialog either way.
    setTimeout(done, 1000);
  });
}

export const fileTitle = (kind: PrintKind, session: Session) => {
  const day = new Date().toISOString().slice(0, 10);
  return `${kind === "brief" ? "Brief" : "Quote"} - ${titleFor(session)} - ${day}`;
};

const today = () => new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

export function PrintSheets({
  session,
  brief,
  checklist,
  questions,
  quote,
}: {
  session: Session;
  brief: BriefRow[];
  checklist: ChecklistRow[];
  questions: QuestionRow[];
  quote: React.ReactNode;
}) {
  if (typeof document === "undefined") return null;
  const title = titleFor(session);
  const deliver = checklist.filter((c) => c.kind === "deliver");
  const confirm = checklist.filter((c) => c.kind === "confirm");
  const open = questions.filter((q) => q.text.trim()).slice(0, 7);
  return createPortal(
    <>
      <div className="print-root" data-kind="brief" aria-hidden="true">
        <header className="ps-head">
          <p className="ps-kicker">Project brief</p>
          <h1>{title}</h1>
          <p className="ps-meta">
            {today()}. Draft: built only from what the client confirmed. Everything else is marked “To be confirmed”.
          </p>
        </header>
        <table className="ps-table">
          <tbody>
            {brief.map((r) => (
              <tr key={r.category}>
                <th scope="row">{r.label}</th>
                <td className={r.status === "tbc" ? "ps-tbc" : undefined}>{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {deliver.length > 0 && (
          <section>
            <h2>Agreed deliverables</h2>
            <ul>
              {deliver.map((c) => (
                <li key={c.id}>{c.text}</li>
              ))}
            </ul>
          </section>
        )}
        {confirm.length > 0 && (
          <section>
            <h2>To confirm before work starts</h2>
            <ul>
              {confirm.map((c) => (
                <li key={c.id}>{c.text}</li>
              ))}
            </ul>
          </section>
        )}
        {open.length > 0 && (
          <section>
            <h2>Open questions</h2>
            <ol>
              {open.map((q) => (
                <li key={q.id}>{q.text}</li>
              ))}
            </ol>
          </section>
        )}
        <section>
          <h2>Original request</h2>
          <blockquote>“{session.result.request}”</blockquote>
        </section>
        <p className="ps-foot">Prepared with BriefReady. Every confirmed point is quoted from the client’s own words.</p>
      </div>
      <div className="print-root" data-kind="quote" aria-hidden="true">
        {quote}
      </div>
    </>,
    document.body,
  );
}
