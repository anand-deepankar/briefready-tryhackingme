"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MAX_REQUEST_CHARS } from "@/lib/limits";
import { SAMPLES } from "@/lib/samples";
import {
  clearLocal,
  deriveBrief,
  deriveChecklist,
  deriveQuestions,
  loadLocal,
  newSession,
  saveLocal,
  type Session,
} from "@/lib/session";
import type { AnalysisResult, ReviewItem } from "@/lib/types";
import { newId } from "@/lib/verify";
import { Dossier } from "./Dossier";
import { OriginalText } from "./OriginalText";
import { BriefTab, ChecklistTab, QuestionsTab } from "./OutputTabs";
import { ReviewTab } from "./ReviewTab";
import { LabelBadge } from "./ui";

type Tab = "review" | "brief" | "checklist" | "questions";

export function BriefReadyApp() {
  const [draft, setDraft] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("review");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [status, setStatus] = useState("");
  const [restored, setRestored] = useState(false);

  // Restore the last session from this browser (after hydration, so server and client HTML match).
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const saved = loadLocal();
      if (saved) {
        setDraft(saved.draft ?? "");
        setSession(saved.session ?? null);
      }
      setRestored(true);
    });
    fetch("/api/analyse")
      .then((r) => r.json())
      .then((d: { aiConfigured?: boolean }) => !cancelled && setAiConfigured(Boolean(d.aiConfigured)))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (restored) saveLocal({ session, draft });
  }, [session, draft, restored]);

  const announce = useCallback((msg: string) => {
    setStatus(msg);
    setTimeout(() => setStatus(""), 2500);
  }, []);

  async function analyse() {
    const text = draft.trim();
    if (!text) {
      setError("Paste a project request first, or pick an example.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json()) as AnalysisResult & { error?: string };
      if (!res.ok || data.error) throw new Error(data.error || `The review failed (HTTP ${res.status}). Try again.`);
      setSession(newSession(data));
      setSelectedId(null);
      setTab("review");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The review failed. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  const update = useCallback((fn: (s: Session) => Session) => {
    setSession((s) => (s ? fn(s) : s));
  }, []);

  const brief = useMemo(() => (session ? deriveBrief(session) : []), [session]);
  const checklist = useMemo(() => (session ? deriveChecklist(session) : []), [session]);
  const questions = useMemo(() => (session ? deriveQuestions(session) : []), [session]);

  function selectItem(id: string) {
    setSelectedId(id);
    setTab("review");
  }

  // ---------------------------------------------------------------------------
  // Input screen
  // ---------------------------------------------------------------------------
  if (!session) {
    return (
      <div className="mx-auto max-w-6xl px-4 pb-14 pt-8 sm:pt-14">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div>
            <h1 className="font-display text-[44px] font-semibold leading-[1.02] text-ivory-50 sm:text-6xl">
              Know what the client actually asked for.
            </h1>
            <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-ivory-100/75">
              Paste the request. BriefReady quotes every fact, flags every vague word and lists what’s missing, so you can
              ask before you quote. It never fills a gap with a guess.
            </p>

            <div className="glass mt-7 rounded-2xl p-4 sm:p-5">
              <label htmlFor="request" className="mb-2 block text-sm font-semibold text-gold-200">
                The client’s request
              </label>
              <textarea
                id="request"
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, MAX_REQUEST_CHARS))}
                rows={7}
                placeholder="Paste the message, email or chat here. For example: Hi! We need a modern website for our bakery, quickly please…"
                className="field-dark w-full p-3.5 text-[15px] leading-relaxed"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <label htmlFor="example" className="sr-only">
                    Try an example
                  </label>
                  <select
                    id="example"
                    value=""
                    onChange={(e) => {
                      const s = SAMPLES.find((x) => x.id === e.target.value);
                      if (s) setDraft(s.text);
                    }}
                    className="field-dark min-w-0 max-w-[210px] px-2.5 py-2 text-sm"
                  >
                    <option value="">Try an example…</option>
                    {SAMPLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                  <span className="whitespace-nowrap text-xs text-ivory-100/50">
                    {draft.length.toLocaleString("en-IN")} / {MAX_REQUEST_CHARS.toLocaleString("en-IN")}
                  </span>
                </div>
                <button type="button" onClick={analyse} disabled={loading} className="btn-gold px-5 py-2.5 text-[15px]">
                  {loading && (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#2a1606]/30 border-t-[#2a1606]" aria-hidden="true" />
                  )}
                  {loading ? "Reading the request…" : "Review this request"}
                </button>
              </div>
              {error && (
                <p role="alert" className="mt-3 rounded-lg border border-[#c94b5d]/50 bg-[#a3283a]/25 px-3 py-2 text-sm text-[#ffd5db]">
                  {error}
                </p>
              )}
              <p className="mt-4 text-xs leading-relaxed text-ivory-100/55">
                Emails and phone numbers are hidden before analysis. The text is read by Groq’s AI service and is not stored
                by BriefReady. Your results stay in this browser.
                {aiConfigured === false && " AI isn’t configured on this server, so built-in rules will be used."}
              </p>
            </div>
          </div>

          <div className="hidden lg:block">
            <Dossier />
          </div>
        </div>

        <div className="mt-12 grid gap-3 sm:grid-cols-3">
          {[
            { label: "confirmed" as const, text: "Stated clearly, with the client’s exact words shown. Only these reach the brief." },
            { label: "unclear" as const, text: "Mentioned but vague, like “modern” or “ASAP”. Each becomes a question." },
            { label: "missing" as const, text: "One of 12 key decisions not mentioned at all, like budget or deadline." },
          ].map((c) => (
            <div key={c.label} className="glass-soft rounded-2xl p-4">
              <LabelBadge label={c.label} />
              <p className="mt-2.5 text-sm leading-relaxed text-ivory-100/75">{c.text}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Results screen
  // ---------------------------------------------------------------------------
  const { result, items } = session;
  const counts = {
    confirmed: items.filter((i) => i.label === "confirmed").length,
    unclear: items.filter((i) => i.label === "unclear").length,
    missing: items.filter((i) => i.label === "missing").length,
  };
  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "review", label: "Review", count: items.length },
    { id: "brief", label: "Brief" },
    { id: "checklist", label: "Checklist" },
    { id: "questions", label: "Questions", count: Math.min(questions.length, 7) },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 pb-14 pt-5">
      <div className="glass mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full border border-gold-300/40 bg-gold-500/15 px-3 py-1 font-semibold text-gold-200">
            Draft: review before sending
          </span>
          <span className="rounded-full bg-white/8 px-3 py-1 text-ivory-100/85">
            {result.mode === "ai" ? "AI review with checked quotes" : "Rules-only review"}
          </span>
          <span className="flex flex-wrap gap-1.5">
            <LabelBadge label="confirmed" className="!font-semibold" />
            <span className="sr-only">:</span>
            <span className="text-ivory-100/85">{counts.confirmed}</span>
            <LabelBadge label="unclear" className="ml-1.5 !font-semibold" />
            <span className="text-ivory-100/85">{counts.unclear}</span>
            <LabelBadge label="missing" className="ml-1.5 !font-semibold" />
            <span className="text-ivory-100/85">{counts.missing}</span>
          </span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setDraft(result.request);
              setSession(null);
            }}
            className="btn-glass text-sm"
          >
            Edit request
          </button>
          <button
            type="button"
            onClick={() => {
              setSession(null);
              setDraft("");
              clearLocal();
            }}
            className="btn-gold text-sm"
          >
            New request
          </button>
        </div>
      </div>

      {result.notice && (
        <p role="status" className="mb-5 rounded-xl border border-[#d58a2c]/45 bg-[#b86b12]/20 px-4 py-2.5 text-sm text-[#fde3b8]">
          {result.notice}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-labelledby="orig-h" className="lg:sticky lg:top-5 lg:self-start">
          <div className="paper rounded-2xl p-5 sm:p-6">
            <h2 id="orig-h" className="mb-2 text-sm font-semibold text-ink-soft">
              Original request
            </h2>
            <OriginalText text={result.request} items={items} selectedId={selectedId} onSelect={selectItem} />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ivory-100/60">
            <mark className="rounded bg-[#d9ebdd] px-1 text-ink underline decoration-[#3f7d5c] underline-offset-2">Confirmed</mark>{" "}
            <mark className="rounded bg-[#fbe3b5] px-1 text-ink underline decoration-[#b86b12] decoration-wavy underline-offset-2">
              Unclear
            </mark>{" "}
            Click a highlight to see its point.
            {result.stats.maskedContacts > 0 && ` ${result.stats.maskedContacts} contact detail(s) hidden.`}
            {result.stats.droppedQuotes > 0 &&
              ` ${result.stats.droppedQuotes} AI point(s) were removed because their quote wasn’t in the request.`}
          </p>
        </section>

        <section aria-label="Results" className="glass min-w-0 rounded-2xl p-3 sm:p-5">
          <div
            role="tablist"
            aria-label="Results"
            className="sticky top-0 z-10 -mx-1 mb-4 flex gap-1 overflow-x-auto rounded-xl bg-mahogany-900/80 p-1 backdrop-blur"
          >
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`panel-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`focus-gold flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-[13px] font-semibold transition sm:px-3 sm:text-sm ${
                  tab === t.id
                    ? "bg-gradient-to-b from-gold-200 via-gold-400 to-gold-500 text-[#2a1606] shadow-[inset_0_1px_0_rgb(255_250_235/0.8),0_2px_0_#6e4f1a]"
                    : "text-ivory-100/70 hover:bg-white/5 hover:text-gold-200"
                }`}
              >
                {t.label}
                {t.count !== undefined && <span className="hidden sm:inline"> ({t.count})</span>}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === "review" && (
              <ReviewTab
                items={items}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onChangeItem={(id, patch) =>
                  update((s) => ({ ...s, items: s.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) }))
                }
                onRemoveItem={(id) => update((s) => ({ ...s, items: s.items.filter((it) => it.id !== id) }))}
                onAddItem={(item: ReviewItem) => update((s) => ({ ...s, items: [...s.items, item] }))}
              />
            )}
            {tab === "brief" && (
              <BriefTab
                rows={brief}
                request={result.request}
                announce={announce}
                onEdit={(c, v) => update((s) => ({ ...s, briefEdits: { ...s.briefEdits, [c]: v } }))}
                onReset={(c) =>
                  update((s) => {
                    const next = { ...s.briefEdits };
                    delete next[c];
                    return { ...s, briefEdits: next };
                  })
                }
              />
            )}
            {tab === "checklist" && (
              <ChecklistTab
                rows={checklist}
                announce={announce}
                onToggle={(id, done) =>
                  update((s) => ({ ...s, checklist: { ...s.checklist, done: { ...s.checklist.done, [id]: done } } }))
                }
                onEdit={(id, text) =>
                  update((s) => ({ ...s, checklist: { ...s.checklist, edits: { ...s.checklist.edits, [id]: text } } }))
                }
                onRemove={(id) =>
                  update((s) => ({ ...s, checklist: { ...s.checklist, removed: [...s.checklist.removed, id] } }))
                }
                onAdd={(entry) =>
                  update((s) => ({ ...s, checklist: { ...s.checklist, custom: [...s.checklist.custom, entry] } }))
                }
              />
            )}
            {tab === "questions" && (
              <QuestionsTab
                rows={questions}
                announce={announce}
                onEdit={(id, text) =>
                  update((s) => ({ ...s, questions: { ...s.questions, edits: { ...s.questions.edits, [id]: text } } }))
                }
                onRemove={(id) =>
                  update((s) => ({ ...s, questions: { ...s.questions, removed: [...s.questions.removed, id] } }))
                }
                onMove={(id, dir) =>
                  update((s) => {
                    const ids = deriveQuestions(s).map((q) => q.id);
                    const i = ids.indexOf(id);
                    const j = i + dir;
                    if (i < 0 || j < 0 || j >= ids.length) return s;
                    [ids[i], ids[j]] = [ids[j], ids[i]];
                    return { ...s, questions: { ...s.questions, order: ids } };
                  })
                }
                onAdd={(text) =>
                  update((s) => ({
                    ...s,
                    questions: { ...s.questions, custom: [...s.questions.custom, { id: newId("q"), text }] },
                  }))
                }
              />
            )}
          </div>
        </section>
      </div>

      <p aria-live="polite" className="sr-only">
        {status}
      </p>
      {status && (
        <div className="btn-gold pointer-events-none fixed bottom-5 left-1/2 z-20 -translate-x-1/2 text-sm">{status}</div>
      )}
    </div>
  );
}
