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
      setError("Paste a project request first.");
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
      if (!res.ok || data.error) throw new Error(data.error || `Something went wrong (HTTP ${res.status}).`);
      setSession(newSession(data));
      setSelectedId(null);
      setTab("review");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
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
      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Turn a vague request into a brief you can trust
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-slate-600">
            Paste what the client sent. BriefReady separates what they actually said from what is unclear or missing, and
            gives you the questions to ask before you quote. It never guesses.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <label htmlFor="request" className="mb-2 block text-sm font-semibold text-slate-800">
            Client’s project request
          </label>
          <textarea
            id="request"
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, MAX_REQUEST_CHARS))}
            rows={8}
            placeholder="For example: Hi! We need a modern website for our bakery, quickly please…"
            className="w-full rounded-lg border border-slate-300 p-3 text-[15px] leading-relaxed focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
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
                className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-700"
              >
                <option value="">Try an example…</option>
                {SAMPLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500">
                {draft.length.toLocaleString("en-IN")} / {MAX_REQUEST_CHARS.toLocaleString("en-IN")}
              </span>
            </div>
            <button
              type="button"
              onClick={analyse}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-indigo-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
            >
              {loading && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
              )}
              {loading ? "Reading the request…" : "Review this request"}
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {error}
            </p>
          )}
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            🔒 Emails and phone numbers are hidden before analysis. The text is sent to Groq’s AI service to be read and is not
            stored by BriefReady. Your results stay in this browser only.
            {aiConfigured === false && " AI is not configured on this server, so built-in rules will be used."}
          </p>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {[
            { label: "confirmed" as const, text: "Stated clearly, with the client’s exact words shown. Only these reach the brief." },
            { label: "unclear" as const, text: "Mentioned but vague, like “modern” or “ASAP”. Turned into a question." },
            { label: "missing" as const, text: "One of 12 key decisions not mentioned at all, like budget or deadline." },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-4">
              <LabelBadge label={c.label} />
              <p className="mt-2 text-sm text-slate-600">{c.text}</p>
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
  const tabs: { id: Tab; label: string }[] = [
    { id: "review", label: `Review (${items.length})` },
    { id: "brief", label: "Brief" },
    { id: "checklist", label: "Checklist" },
    { id: "questions", label: `Questions (${Math.min(questions.length, 7)})` },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-amber-100 px-3 py-1 font-semibold text-amber-900">Draft: review before sending</span>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">
            {result.mode === "ai" ? "AI review with checked quotes" : "Rules-only review"}
          </span>
          <span className="text-slate-600">
            {counts.confirmed} confirmed · {counts.unclear} unclear · {counts.missing} missing
          </span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setDraft(result.request);
              setSession(null);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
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
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-900"
          >
            New request
          </button>
        </div>
      </div>

      {result.notice && (
        <p role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {result.notice}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-labelledby="orig-h" className="lg:sticky lg:top-4 lg:self-start">
          <h2 id="orig-h" className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            Original request
          </h2>
          <OriginalText text={result.request} items={items} selectedId={selectedId} onSelect={selectItem} />
          <p className="mt-2 text-xs text-slate-500">
            <mark className="rounded bg-emerald-100 px-1 underline decoration-emerald-700 underline-offset-2">Confirmed</mark>{" "}
            <mark className="rounded bg-amber-100 px-1 underline decoration-amber-600 decoration-wavy underline-offset-2">Unclear</mark>{" "}
            Click a highlight to see the point.
            {result.stats.maskedContacts > 0 && ` ${result.stats.maskedContacts} contact detail(s) hidden.`}
            {result.stats.droppedQuotes > 0 &&
              ` ${result.stats.droppedQuotes} AI point(s) were removed because their quote wasn’t found in the request.`}
          </p>
        </section>

        <section aria-label="Results" className="min-w-0">
          <div role="tablist" aria-label="Results" className="sticky top-0 z-10 -mx-1 mb-3 flex gap-1 overflow-x-auto bg-slate-50 px-1 py-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`panel-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${
                  tab === t.id ? "bg-white text-indigo-800 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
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
        <div className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">
          {status}
        </div>
      )}
    </div>
  );
}
