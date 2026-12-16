"use client";

import { useEffect, useState } from "react";

const KEY = "briefready:guide-dismissed";

type Step = { title: string; text: string; tab: "review" | "questions" | "replies" };

const STEPS: Step[] = [
  { title: "Check the points", text: "Click a highlight to see where a point came from. Change anything that’s wrong.", tab: "review" },
  { title: "Send the questions", text: "Copy them as an email or chat, or send the client an answer link.", tab: "questions" },
  { title: "Accept the answers", text: "Approve what the client replied. The brief and checklist update.", tab: "replies" },
];

/** A three-step guide for first-time users. Hidden for good once dismissed. */
export function NextSteps({ onGo }: { onGo: (tab: Step["tab"]) => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setShow(localStorage.getItem(KEY) !== "1");
      } catch {
        setShow(true);
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // ignore
    }
  };
  return (
    <section aria-label="What to do next" className="mb-4 flex items-start gap-3 rounded-xl border border-gold-300/15 bg-white/[0.04] px-3 py-2.5 sm:items-center">
      <ol className="grid flex-1 gap-1 sm:grid-cols-3 sm:gap-3">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <button
              type="button"
              onClick={() => onGo(s.tab)}
              title={s.text}
              className="focus-gold group flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 text-left hover:bg-white/5"
            >
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-gold-300/50 font-display text-[15px] font-semibold leading-none text-gold-200"
              >
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ivory-50 group-hover:text-gold-200">{s.title}</span>
                <span className="hidden text-xs leading-snug text-ivory-100/55 lg:block">{s.text}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <button type="button" onClick={dismiss} className="focus-gold shrink-0 rounded px-1 text-xs text-ivory-100/55 underline underline-offset-2 hover:text-gold-200">
        Hide
      </button>
    </section>
  );
}
