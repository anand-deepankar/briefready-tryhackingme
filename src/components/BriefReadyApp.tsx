"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HistoryEntry, StorageMode } from "@/lib/history";
import { MAX_REQUEST_CHARS } from "@/lib/limits";
import { SAMPLES } from "@/lib/samples";
import {
  acceptProposals,
  clearLocal,
  deriveBrief,
  deriveChecklist,
  deriveQuestions,
  deliverableNoun,
  langOf,
  loadLocal,
  progressOf,
  newSession,
  recordChanges,
  rejectProposals,
  saveLocal,
  typeOf,
  withProjectType,
  type Session,
} from "@/lib/session";
import type { AnalysisResult, Lang, ReviewItem } from "@/lib/types";
import { newId } from "@/lib/verify";
import { Dossier } from "./Dossier";
import { DemoSignIn, HistoryModal, OPEN_HISTORY_EVENT, type Role } from "./HistoryModal";
import { NextSteps } from "./NextSteps";
import { ProgressPanel } from "./ProgressPanel";
import { ProjectSketch } from "./ProjectSketch";
import { ProjectTypePicker } from "./ProjectTypePicker";
import { OriginalText } from "./OriginalText";
import { BriefTab, ChecklistTab, QuestionsTab } from "./OutputTabs";
import { deliveryDate } from "@/lib/calendar";
import { titleFor } from "@/lib/history";
import { chatText, type ImportedFile } from "@/lib/importFile";
import { ChatPicker, FileImportButton, readImport } from "./FileImport";
import { fileTitle, PrintSheets, printDocument } from "./PrintSheets";
import { QuoteSheet, QuoteTab } from "./QuoteTab";
import { RepliesTab, useAnswerLink } from "./RepliesTab";
import { ReviewTab } from "./ReviewTab";
import { LabelBadge } from "./ui";
import { decisionFor } from "@/lib/decisions";

type Tab = "review" | "brief" | "checklist" | "questions" | "replies" | "quote";

export function BriefReadyApp() {
  const [draft, setDraft] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trimmed, setTrimmed] = useState(false);
  // A WhatsApp chat or email read from a file, so the person can pick whose messages to review.
  const [imported, setImported] = useState<{ file: ImportedFile; name: string; chosen: string | null } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [tab, setTab] = useState<Tab>("review");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Language chosen by a viewer who can't edit (kept on this screen only).
  const [viewLang, setViewLang] = useState<Lang | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [status, setStatus] = useState("");
  const [restored, setRestored] = useState(false);
  // Shared history
  const [entryId, setEntryId] = useState<string | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [fromHistory, setFromHistory] = useState(false);
  // Signed in as the owner, as the demo owner (who may change only demo requests), or not at all.
  const [role, setRole] = useState<Role>(null);
  // Whether the saved request open now was saved in the demo.
  const [entryDemo, setEntryDemo] = useState(false);
  const [demoPassword, setDemoPassword] = useState<string | null>(null);
  const isOwner = role === "owner" || (role === "demo" && entryDemo);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [share, setShare] = useState(false);
  const [storage, setStorage] = useState<StorageMode | null>(null);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirty = useRef(false);
  const [lastSynced, setLastSynced] = useState<number | null>(null);
  const lastUpdatedAt = useRef<number | null>(null);

  // Restore the last session from this browser (after hydration, so server and client HTML match).
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const saved = loadLocal();
      if (saved) {
        setDraft(saved.draft ?? "");
        setSession(saved.session ?? null);
        setEntryId(saved.entryId ?? null);
        setReadOnly(Boolean(saved.readOnly));
        setFromHistory(Boolean(saved.fromHistory));
        setEntryDemo(Boolean(saved.entryDemo));
      }
      setRestored(true);
    });
    fetch("/api/owner", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { owner?: boolean; role?: Role; demo?: { password: string } | null }) => {
        if (cancelled) return;
        setRole(d.role ?? (d.owner ? "owner" : null));
        setDemoPassword(d.demo?.password ?? null);
      })
      .catch(() => undefined);
    const openHistory = () => setHistoryOpen(true);
    window.addEventListener(OPEN_HISTORY_EVENT, openHistory);
    fetch("/api/analyse")
      .then((r) => r.json())
      .then((d: { aiConfigured?: boolean }) => !cancelled && setAiConfigured(Boolean(d.aiConfigured)))
      .catch(() => undefined);
    return () => {
      cancelled = true;
      window.removeEventListener(OPEN_HISTORY_EVENT, openHistory);
    };
  }, []);

  useEffect(() => {
    if (restored) saveLocal({ session, draft, entryId, readOnly, fromHistory, entryDemo });
  }, [session, draft, restored, entryId, readOnly, fromHistory, entryDemo]);

  // The owner's edits to a saved request are written back to the shared history.
  useEffect(() => {
    if (!session || !entryId || !isOwner || readOnly || !dirty.current) return;
    const t = setTimeout(async () => {
      dirty.current = false;
      setSaveState("saving");
      try {
        const { items, briefEdits, checklist, questions, progress, projectType, questionLang } = session;
        const { replies, pendingProposals, handledProposals, replyLink, quote, changes } = session;
        const res = await fetch(`/api/requests/${entryId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items,
            briefEdits,
            checklist,
            questions,
            progress: progress ?? { dueAt: null },
            projectType: projectType ?? null,
            questionLang: questionLang ?? null,
            replies: replies ?? [],
            pendingProposals: pendingProposals ?? [],
            handledProposals: handledProposals ?? [],
            replyLink: replyLink ?? null,
            quote: quote ?? null,
            changes: changes ?? [],
          }),
        });
        setSaveState(res.ok ? "saved" : "error");
      } catch {
        setSaveState("error");
      }
    }, 700);
    return () => clearTimeout(t);
  }, [session, entryId, isOwner, readOnly]);

  // Live updates: someone following a saved project (not the owner) sees changes within 15 seconds.
  const following = Boolean(session && entryId && fromHistory && !isOwner);
  useEffect(() => {
    if (!following || !entryId) return;
    let stopped = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/requests/${entryId}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { entry?: HistoryEntry };
        if (stopped || !data.entry) return;
        if (data.entry.updatedAt !== lastUpdatedAt.current) {
          lastUpdatedAt.current = data.entry.updatedAt;
          dirty.current = false;
          setSession(data.entry.session);
        }
        setLastSynced(Date.now());
      } catch {
        // Offline for a moment; the next poll will catch up.
      }
    };
    const t = setInterval(poll, 15_000);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [following, entryId]);

  const announce = useCallback((msg: string) => {
    setStatus(msg);
    setTimeout(() => setStatus(""), 2500);
  }, []);

  const applyImport = useCallback(
    (file: ImportedFile, name: string) => {
      const chat = file.kind === "whatsapp" && file.people.length >= 2;
      const chosen = chat ? file.people[0].name : null;
      const text = chat ? chatText(file.messages, chosen) : file.text;
      setImported(chat ? { file, name, chosen } : null);
      setTrimmed(text.length > MAX_REQUEST_CHARS);
      setDraft(text.slice(0, MAX_REQUEST_CHARS));
      setError(null);
      announce(`Read ${name}${file.kind === "whatsapp" ? " (WhatsApp chat)" : file.kind === "email" ? " (email)" : ""}.`);
    },
    [announce],
  );

  // While client answers wait for a decision, the tab title shows how many.
  const pendingCount = session && !readOnly ? (session.pendingProposals ?? []).length : 0;
  useEffect(() => {
    const base = "BriefReady: turn a vague request into a brief you can trust";
    if (document.documentElement.dataset.print) return;
    document.title = pendingCount ? `(${pendingCount}) ${base}` : base;
  }, [pendingCount]);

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
        body: JSON.stringify({ text, save: share, replaceId: isOwner && replaceId ? replaceId : undefined }),
      });
      // An error page from a proxy or the host isn't JSON; fall back to a plain message.
      const data = (await res.json().catch(() => ({}))) as {
        result?: AnalysisResult;
        entryId?: string | null;
        demo?: boolean;
        storage?: StorageMode;
        error?: string;
      };
      if (!res.ok || data.error || !data.result)
        throw new Error(data.error || `The review failed (HTTP ${res.status}). Try again.`);
      setSession(newSession(data.result));
      setImported(null);
      setEntryId(data.entryId ?? null);
      if (!replaceId) setEntryDemo(Boolean(data.demo));
      setStorage(data.storage ?? null);
      setReadOnly(false);
      setFromHistory(Boolean(isOwner && replaceId));
      setReplaceId(null);
      setSaveState("idle");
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
    dirty.current = true;
    // Every change to the review also records what changed in the brief, and why.
    setSession((s) => (s ? recordChanges(s, fn(s)) : s));
  }, []);

  const answerLink = useAnswerLink({
    session,
    update,
    enabled: Boolean(session) && !readOnly,
    ownerSignedIn: role === "owner",
    announce,
  });

  const acceptReply = useCallback(
    (keys: string[]) => {
      if (!session) return;
      const accepted = (session.pendingProposals ?? []).filter((p) => keys.includes(p.key));
      update((s) => acceptProposals(s, keys));
      const names = [...new Set(accepted.map((p) => decisionFor(p.category, typeOf(session)).label))];
      announce(
        accepted.length === 1
          ? `${names[0]} updated from the client’s reply. Brief, checklist and questions updated.`
          : `${accepted.length} answers accepted. Brief, checklist and questions updated.`,
      );
    },
    [session, update, announce],
  );

  async function openEntry(id: string) {
    try {
      const res = await fetch(`/api/requests/${id}`, { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as { entry?: HistoryEntry; owner?: boolean; error?: string };
      if (!res.ok || !data.entry) throw new Error(data.error || "That request couldn’t be opened.");
      dirty.current = false;
      lastUpdatedAt.current = data.entry.updatedAt;
      setLastSynced(Date.now());
      setSession(data.entry.session);
      setEntryId(id);
      setEntryDemo(Boolean(data.entry.demo));
      setReadOnly(!data.owner);
      setFromHistory(true);
      setSaveState("idle");
      setSelectedId(null);
      setTab("review");
      setHistoryOpen(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      announce(e instanceof Error ? e.message : "That request couldn’t be opened.");
    }
  }

  const onOwnerChange = useCallback(
    (next: Role) => {
      setRole(next);
      // A request opened from the history is editable only by the owner, or by the demo owner if it's a demo request.
      if (entryId && fromHistory) setReadOnly(!(next === "owner" || (next === "demo" && entryDemo)));
    },
    [entryId, fromHistory, entryDemo],
  );

  const history = (
    <HistoryModal
      open={historyOpen}
      onClose={() => setHistoryOpen(false)}
      onOpen={openEntry}
      currentId={entryId}
      onOwnerChange={onOwnerChange}
    />
  );

  const brief = useMemo(() => (session ? deriveBrief(session) : []), [session]);
  const checklist = useMemo(() => (session ? deriveChecklist(session) : []), [session]);
  const questions = useMemo(
    () => (session ? deriveQuestions(readOnly && viewLang ? { ...session, questionLang: viewLang } : session) : []),
    [session, readOnly, viewLang],
  );
  const progress = useMemo(() => (session ? progressOf(session) : null), [session]);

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
        {history}
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div>
            <h1 className="reveal font-display text-[44px] font-semibold leading-[1.02] text-ivory-50 sm:text-6xl">
              Know what the client actually asked for.
            </h1>
            <p className="reveal mt-4 max-w-xl text-[17px] leading-relaxed text-ivory-100/75">
              Paste the request, in English, Hinglish or Hindi. BriefReady quotes every fact, flags every vague word and lists
              what’s missing for that kind of project, so you can ask before you quote. It never fills a gap with a guess.
            </p>

            <div
              className={`glass reveal-lg mt-7 rounded-2xl p-4 sm:p-5 ${dragging ? "ring-2 ring-gold-300/70" : ""}`}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) {
                  e.preventDefault();
                  setDragging(true);
                }
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={async (e) => {
                const file = e.dataTransfer.files?.[0];
                setDragging(false);
                if (!file) return;
                e.preventDefault();
                try {
                  applyImport(await readImport(file), file.name);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "That file couldn’t be read.");
                }
              }}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="request" className="block text-sm font-semibold text-gold-200">
                  {replaceId ? "Update the saved request" : "The client’s request"}
                </label>
                <FileImportButton
                  onImported={applyImport}
                  onError={setError}
                  label="Upload a chat or email"
                  className="btn-glass px-3 py-1 text-xs"
                />
              </div>
              <textarea
                id="request"
                value={draft}
                onChange={(e) => {
                  setTrimmed(e.target.value.length > MAX_REQUEST_CHARS);
                  setDraft(e.target.value.slice(0, MAX_REQUEST_CHARS));
                }}
                aria-describedby="request-hint"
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
                  {loading ? "Reading the request…" : replaceId ? "Update this request" : "Review this request"}
                </button>
              </div>
              <p id="request-hint" className="mt-1.5 text-xs text-ivory-100/50">
                Or drop a WhatsApp chat export (.txt) or an email (.eml) here. Files are read in your browser, not uploaded.
              </p>
              {imported && (
                <ChatPicker
                  file={imported.file}
                  chosen={imported.chosen}
                  onChoose={(name, text) => {
                    setImported({ ...imported, chosen: name });
                    setTrimmed(text.length > MAX_REQUEST_CHARS);
                    setDraft(text.slice(0, MAX_REQUEST_CHARS));
                  }}
                />
              )}
              {trimmed && (
                <p role="status" className="mt-3 rounded-lg border border-[#d58a2c]/45 bg-[#b86b12]/20 px-3 py-2 text-sm text-[#fde3b8]">
                  That was longer than {MAX_REQUEST_CHARS.toLocaleString("en-IN")} characters, so only the first part was kept. Paste the
                  most important part of the request if something is cut off.
                </p>
              )}
              {error && (
                <p role="alert" className="mt-3 rounded-lg border border-[#c94b5d]/50 bg-[#a3283a]/25 px-3 py-2 text-sm text-[#ffd5db]">
                  {error}
                </p>
              )}
              {!replaceId && (
                <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm text-ivory-100/85">
                  <input
                    type="checkbox"
                    checked={share}
                    onChange={(e) => setShare(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#c9a04e]"
                  />
                  <span>
                    Add this request to the shared history.{" "}
                    <span className="text-ivory-100/55">Anyone using this site can view it (personal details hidden).</span>
                  </span>
                </label>
              )}
              <p className="mt-3 text-xs leading-relaxed text-ivory-100/55">
                Contact details, ID and bank numbers, passwords, and names or addresses you label are hidden before analysis.
                The text is read by Groq’s AI service. Only requests you add to the shared history are kept, and only the owner
                can change or delete them.
                {aiConfigured === false && " AI isn’t configured on this server, so built-in rules will be used."}
              </p>
            </div>
            {demoPassword && !role && (
              <div className="mt-4">
                <DemoSignIn compact password={demoPassword} onSignedIn={() => setRole("demo")} />
              </div>
            )}
            {role === "demo" && (
              <p className="mt-4 rounded-xl border border-gold-300/30 bg-gold-500/10 px-3 py-2.5 text-sm leading-relaxed text-ivory-100/85">
                <strong className="font-semibold text-gold-200">Signed in as the demo owner.</strong> Tick “Add this request to the shared
                history” to save a demo request. You can then change it, set a delivery date and tick off progress, open it in a private
                window to follow it live as a client, and reply to messages in the demo inbox.
              </p>
            )}
          </div>

          <div className="reveal-lg hidden lg:block">
            <Dossier />
          </div>
        </div>

        <div className="mt-12 grid gap-3 sm:grid-cols-3">
          {[
            { label: "confirmed" as const, text: "Stated clearly, with the client’s exact words shown. Only these reach the brief." },
            { label: "unclear" as const, text: "Mentioned but vague, like “modern” or “ASAP”. Each becomes a question." },
            {
              label: "missing" as const,
              text: "A key decision for this kind of project that isn’t mentioned at all, like budget, deadline or payments for a store.",
            },
          ].map((c) => (
            <div key={c.label} className="glass reveal rounded-2xl p-4">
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
    ...(readOnly
      ? []
      : [
          { id: "replies" as const, label: "Replies", count: (session.pendingProposals ?? []).length || undefined },
          { id: "quote" as const, label: "Quote" },
        ]),
  ];

  const historyNote = readOnly
    ? "You’re viewing a saved request. Only the owner can change it, but you can copy anything or review a new request."
    : entryId && isOwner
      ? `${role === "demo" ? "Demo owner: your changes save to this demo request automatically." : "Owner: your changes save to the shared history automatically."}${
          saveState === "saving" ? " Saving…" : saveState === "saved" ? " Saved." : saveState === "error" ? " The last change didn’t save; try again." : ""
        }`
      : entryId
        ? `Saved to the shared history as reviewed${
            storage === "temporary" ? " (temporary storage until the owner connects a database)" : ""
          }. Changes you make here stay in this browser; only the owner can change the saved copy.`
        : "Not saved to the shared history. Your results stay in this browser.";

  const projectTitle = titleFor(session);
  const due = deliveryDate(items, session.progress?.dueAt);
  const calendar = due
    ? { date: due, title: `Deliver: ${projectTitle}`, details: `Delivery date for ${projectTitle}, from the brief in BriefReady.` }
    : null;
  const quote = session.quote ?? null;
  const printSheets = (
    <PrintSheets
      session={session}
      brief={brief}
      checklist={checklist}
      questions={questions}
      quote={quote && !readOnly ? <QuoteSheet quote={quote} items={items} projectType={typeOf(session)} title={projectTitle} /> : null}
    />
  );

  const progressPanel = progress ? (
    <ProgressPanel
          info={progress}
          rows={checklist}
          noun={deliverableNoun(session)}
          canEdit={!readOnly}
          live={following}
          lastSynced={lastSynced}
          onToggle={(id, done) =>
            update((s) => ({ ...s, checklist: { ...s.checklist, done: { ...s.checklist.done, [id]: done } } }))
          }
          onSetDue={(dueAt) => update((s) => ({ ...s, progress: { dueAt } }))}
        />
  ) : null;

  const typePicker = (
    <ProjectTypePicker
        value={typeOf(session)}
        detected={result.projectType ?? "website"}
        chosenByUser={Boolean(session.projectType)}
        readOnly={readOnly}
        onChange={(t) => {
          update((s) => withProjectType(s, t));
          announce(`Project type set to ${t === "store" ? "online store" : t === "app" ? "mobile app" : t === "design" ? "branding or design" : "website"}. Missing points updated.`);
        }}
      />
  );

  return (
    <div className="mx-auto max-w-7xl px-4 pb-14 pt-5">
      {history}
      {printSheets}
      <div className="glass mb-4 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full border border-gold-300/40 bg-gold-500/15 px-3 py-1 font-semibold text-gold-200">
              Draft: review before sending
            </span>
            <span className="rounded-full bg-white/8 px-3 py-1 text-ivory-100/85">
              {result.mode === "ai" ? "AI review with checked quotes" : "Rules-only review"}
            </span>
            <span className="flex flex-wrap items-center gap-1.5">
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
            {!readOnly && (!fromHistory || isOwner) && (
              <button
                type="button"
                onClick={() => {
                  setDraft(result.request);
                  setReplaceId(isOwner && entryId ? entryId : null);
                  setSession(null);
                }}
                className="btn-glass text-sm"
              >
                Edit request
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setDraft("");
                setEntryId(null);
                setReadOnly(false);
                setFromHistory(false);
                setReplaceId(null);
                clearLocal();
              }}
              className="btn-gold text-sm"
            >
              New request
            </button>
          </div>
        </div>
        {!readOnly && (
          <p role="status" className="mt-2 text-xs leading-relaxed text-ivory-100/60">
            {historyNote}
          </p>
        )}
      </div>

      {readOnly && (
        <p role="status" className="mb-4 rounded-xl border border-gold-300/40 bg-gold-500/15 px-4 py-2.5 text-sm text-gold-200">
          {historyNote}
        </p>
      )}

      {result.notice && (
        <p role="status" className="mb-4 rounded-xl border border-[#d58a2c]/45 bg-[#b86b12]/20 px-4 py-2.5 text-sm text-[#fde3b8]">
          {result.notice}
        </p>
      )}

      {!readOnly && (
        <NextSteps
          onGo={(t) => {
            setTab(t);
            setTimeout(() => document.getElementById(`tab-${t}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
          }}
        />
      )}

      {/* Someone following a shared project cares most about progress, so it comes first for them. */}
      {readOnly && <div className="mb-4">{progressPanel}</div>}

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
            {result.stats.maskedContacts > 0 && ` ${result.stats.maskedContacts} personal detail(s) hidden.`}
            {result.stats.droppedQuotes > 0 &&
              ` ${result.stats.droppedQuotes} AI point(s) were removed because their quote wasn’t in the request.`}
          </p>
        </section>

        <section aria-label="Results" className="glass min-w-0 rounded-2xl p-3 sm:p-5">
          {typePicker}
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
                projectType={typeOf(session)}
                readOnly={readOnly}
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
                readOnly={readOnly}
                request={result.request}
                announce={announce}
                onPrint={() => printDocument("brief", fileTitle("brief", session))}
                calendar={calendar}
                changes={session.changes ?? []}
                onCheckScope={
                  readOnly
                    ? undefined
                    : () => {
                        setTab("replies");
                        setTimeout(() => {
                          document.getElementById("scope-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
                          document.getElementById("scope-text")?.focus({ preventScroll: true });
                        }, 50);
                      }
                }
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
                readOnly={readOnly}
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
                projectType={typeOf(session)}
                lang={readOnly && viewLang ? viewLang : langOf(session)}
                clientLang={result.language ?? "en"}
                onLang={(l) => (readOnly ? setViewLang(l) : update((s) => ({ ...s, questionLang: l })))}
                readOnly={readOnly}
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
                onGetAnswers={readOnly ? undefined : () => setTab("replies")}
              />
            )}
            {tab === "quote" && !readOnly && (
              <QuoteTab
                quote={quote}
                items={items}
                projectType={typeOf(session)}
                title={projectTitle}
                onChange={(q) => update((s) => ({ ...s, quote: q }))}
                onPrint={() => printDocument("quote", fileTitle("quote", session))}
                announce={announce}
              />
            )}
            {tab === "replies" && !readOnly && (
              <RepliesTab
                session={session}
                questions={questions}
                lang={langOf(session)}
                noun={deliverableNoun(session)}
                status={answerLink.status}
                onCheck={() => void answerLink.check(true)}
                update={update}
                onAccept={acceptReply}
                onReject={(keys) => {
                  update((s) => rejectProposals(s, keys));
                  announce(keys.length === 1 ? "Answer rejected. Nothing in the review changed." : "Answers rejected. Nothing in the review changed.");
                }}
                announce={announce}
              />
            )}
          </div>
        </section>
      </div>

      {!readOnly && <div className="mt-6">{progressPanel}</div>}

      <ProjectSketch items={items} request={result.request} projectType={typeOf(session)} />

      <p aria-live="polite" className="sr-only">
        {status}
      </p>
      {status && (
        <div className="btn-gold pointer-events-none fixed bottom-5 left-1/2 z-20 -translate-x-1/2 text-sm">{status}</div>
      )}
    </div>
  );
}
