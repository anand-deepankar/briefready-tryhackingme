"use client";

import { useEffect, useMemo, useState } from "react";
import { MAX_ANSWER_CHARS, MAX_NOTE_CHARS } from "@/lib/limits";
import type { Lang } from "@/lib/types";

interface LinkView {
  id: string;
  title: string;
  lang: Lang;
  questions: { id: string; text: string; english: string | null }[];
  answers: Record<string, string>;
  note: string;
  updatedAt: number;
  answeredAt: number | null;
  version: number;
}

const COPY: Record<
  Lang,
  {
    heading: string;
    intro: string;
    notSure: string;
    youDecide: string;
    note: string;
    notePlaceholder: string;
    placeholder: string;
    send: string;
    update: string;
    sending: string;
    sent: string;
    progress: (n: number, total: number) => string;
    empty: string;
    unsent: string;
    english: string;
  }
> = {
  en: {
    heading: "",
    intro: "Your answers go straight to the person preparing your quote. Short answers are fine. Skip anything you haven’t decided yet.",
    notSure: "Not sure yet",
    youDecide: "You decide",
    note: "Anything else you’d like to add?",
    notePlaceholder: "Optional",
    placeholder: "Your answer",
    send: "Send answers",
    update: "Update answers",
    sending: "Sending…",
    sent: "Thank you, your answers were sent. You can change them here any time in the next 30 days.",
    progress: (n, t) => `${n} of ${t} answered`,
    empty: "Answer at least one question first.",
    unsent: "You have changes that haven’t been sent yet.",
    english: "In English",
  },
  hinglish: {
    heading: "Aapke project ke baare mein kuch sawaal",
    intro: "Aapke jawab seedhe quote banane wale tak jayenge. Chhote jawab bhi chalenge. Jo abhi decide nahi hai, use chhod dijiye.",
    notSure: "Abhi pata nahi",
    youDecide: "Aap decide karo",
    note: "Kuch aur batana hai?",
    notePlaceholder: "Zaroori nahi",
    placeholder: "Aapka jawab",
    send: "Jawab bhejiye",
    update: "Jawab update kijiye",
    sending: "Bhej rahe hain…",
    sent: "Shukriya! Aapke jawab pahunch gaye. Agle 30 din tak aap yahan inhe badal sakte hain.",
    progress: (n, t) => `${t} mein se ${n} ke jawab`,
    empty: "Kam se kam ek sawaal ka jawab dijiye.",
    unsent: "Kuch badlav abhi bheje nahi gaye hain.",
    english: "English mein",
  },
  hi: {
    heading: "आपके प्रोजेक्ट के बारे में कुछ सवाल",
    intro: "आपके जवाब सीधे कोटेशन बनाने वाले तक जाएंगे। छोटे जवाब भी ठीक हैं। जो अभी तय नहीं है, उसे छोड़ दीजिए।",
    notSure: "अभी पता नहीं",
    youDecide: "आप तय कर लीजिए",
    note: "कुछ और बताना है?",
    notePlaceholder: "ज़रूरी नहीं",
    placeholder: "आपका जवाब",
    send: "जवाब भेजिए",
    update: "जवाब अपडेट कीजिए",
    sending: "भेज रहे हैं…",
    sent: "धन्यवाद! आपके जवाब पहुँच गए। अगले 30 दिन तक आप इन्हें यहाँ बदल सकते हैं।",
    progress: (n, t) => `${t} में से ${n} के जवाब`,
    empty: "कम से कम एक सवाल का जवाब दीजिए।",
    unsent: "कुछ बदलाव अभी भेजे नहीं गए हैं।",
    english: "अंग्रेज़ी में",
  },
};

const INVALID = "This answer link isn’t valid any more. Ask the person who sent it for a new one.";

type Draft = { answers: Record<string, string>; note: string; at: number };
const draftKey = (id: string) => `briefready:answer-draft:${id}`;

function readDraft(id: string): Draft | null {
  try {
    return JSON.parse(localStorage.getItem(draftKey(id)) || "null") as Draft | null;
  } catch {
    return null;
  }
}

function writeDraft(id: string, d: Draft | null) {
  try {
    if (d) localStorage.setItem(draftKey(id), JSON.stringify(d));
    else localStorage.removeItem(draftKey(id));
  } catch {
    // The page still works without storage.
  }
}

const keepDraft = (id: string, answers: Record<string, string>, note: string) => writeDraft(id, { answers, note, at: Date.now() });

/** Reads "#<id>.<key>" from the address. The key never reaches server logs because it stays after the #. */
function parseHash(): { id: string; key: string } | null {
  const m = window.location.hash.match(/^#([a-f0-9]{16})\.([A-Za-z0-9_-]{10,100})$/);
  return m ? { id: m[1], key: m[2] } : null;
}

export function AnswerForm() {
  const [state, setState] = useState<"loading" | "ready" | "invalid" | "offline">("loading");
  const [link, setLink] = useState<LinkView | null>(null);
  const [auth, setAuth] = useState<{ id: string; key: string } | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  async function load(a: { id: string; key: string }) {
    try {
      const res = await fetch(`/api/replies/${a.id}`, { cache: "no-store", headers: { "x-reply-key": a.key } });
      if (res.status === 404) return setState("invalid");
      if (!res.ok) return setState("offline");
      const { link: v } = (await res.json()) as { link: LinkView };
      const draft = readDraft(v.id);
      const useDraft = draft && draft.at > v.updatedAt;
      setLink(v);
      setAnswers(useDraft ? draft.answers : v.answers);
      setNote(useDraft ? draft.note : v.note);
      setDirty(Boolean(useDraft));
      setState("ready");
    } catch {
      setState("offline");
    }
  }

  useEffect(() => {
    const t = setTimeout(() => {
      const a = parseHash();
      if (!a) return setState("invalid");
      setAuth(a);
      void load(a);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const lang = link?.lang ?? "en";
  const c = COPY[lang];
  const answered = useMemo(() => (link ? link.questions.filter((q) => answers[q.id]?.trim()).length : 0), [link, answers]);

  function change(next: Record<string, string>, nextNote: string) {
    setAnswers(next);
    setNote(nextNote);
    setDirty(true);
    setMessage(null);
    if (link) keepDraft(link.id, next, nextNote);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!link || !auth || sending) return;
    if (!answered && !note.trim()) {
      setMessage({ tone: "error", text: c.empty });
      return;
    }
    setSending(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/replies/${link.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-reply-key": auth.key },
        body: JSON.stringify({ answers, note, version: link.version }),
      });
      const data = (await res.json().catch(() => ({}))) as { link?: LinkView; error?: string };
      if (res.status === 404) return setState("invalid");
      if (res.status === 409 && data.link) {
        // Changed elsewhere: keep what's typed here, so it can be checked and sent again.
        setLink({ ...data.link });
        setMessage({ tone: "error", text: data.error ?? "These answers were changed somewhere else. Check them and send again." });
        return;
      }
      if (!res.ok || !data.link) throw new Error(data.error || "Your answers couldn’t be sent. Try again.");
      setLink(data.link);
      setAnswers(data.link.answers);
      setNote(data.link.note);
      setDirty(false);
      writeDraft(link.id, null);
      setMessage({ tone: "ok", text: c.sent });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error && err.message !== "Failed to fetch" ? err.message : "You seem to be offline. Your answers are kept on this device; try again in a moment.",
      });
    } finally {
      setSending(false);
    }
  }

  if (state === "loading") {
    return (
      <p role="status" className="py-24 text-center text-ivory-100/70">
        Loading the questions…
      </p>
    );
  }
  if (state === "invalid" || state === "offline" || !link) {
    return (
      <div className="paper mx-auto mt-10 max-w-xl rounded-2xl p-6 text-center">
        <p role="alert" className="text-[17px] leading-relaxed">
          {state === "offline" ? "The questions couldn’t be loaded. Check your connection and reload the page." : INVALID}
        </p>
        {state === "offline" && auth && (
          <button type="button" className="btn-ink mt-4" onClick={() => void load(auth)}>
            Try again
          </button>
        )}
      </div>
    );
  }

  const sentOnce = link.version > 0;
  return (
    <form onSubmit={send} className="paper mx-auto max-w-2xl rounded-2xl p-5 sm:p-8" lang={lang === "en" ? "en" : lang === "hi" ? "hi" : "hi-Latn"}>
      <h1 className="font-display text-[34px] font-semibold leading-tight text-ink sm:text-[40px]">{c.heading || link.title}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{c.intro}</p>
      <p className="mt-3 text-sm font-semibold text-gold-700" aria-live="polite">
        {c.progress(answered, link.questions.length)}
      </p>

      <ol className="mt-6 space-y-6">
        {link.questions.map((q, i) => {
          const id = `a-${q.id}`;
          return (
            <li key={q.id}>
              <label htmlFor={id} className="block">
                <span className="flex gap-2.5 text-[16px] font-semibold leading-snug text-ink">
                  <span className="font-display text-xl leading-none text-gold-700" aria-hidden="true">
                    {i + 1}.
                  </span>
                  <span>{q.text}</span>
                </span>
                {q.english && q.english !== q.text && (
                  <span className="mt-1 block pl-6 text-[13px] leading-snug text-ink-soft" lang="en">
                    <span className="sr-only">{c.english}: </span>
                    {q.english}
                  </span>
                )}
              </label>
              <textarea
                id={id}
                value={answers[q.id] ?? ""}
                onChange={(e) => change({ ...answers, [q.id]: e.target.value.slice(0, MAX_ANSWER_CHARS) }, note)}
                rows={2}
                placeholder={c.placeholder}
                className="field-paper mt-2 w-full px-3 py-2.5 text-[15px] leading-relaxed"
              />
              <div className="mt-1.5 flex flex-wrap gap-2">
                {[c.notSure, c.youDecide].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    aria-label={`${chip} (${i + 1})`}
                    onClick={() => change({ ...answers, [q.id]: chip }, note)}
                    className={`btn-ink !px-2.5 !py-1 text-xs ${answers[q.id] === chip ? "!bg-gold-200" : ""}`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>

      <label htmlFor="a-note" className="mt-8 block text-[16px] font-semibold text-ink">
        {c.note}
      </label>
      <textarea
        id="a-note"
        value={note}
        onChange={(e) => change(answers, e.target.value.slice(0, MAX_NOTE_CHARS))}
        rows={3}
        placeholder={c.notePlaceholder}
        className="field-paper mt-2 w-full px-3 py-2.5 text-[15px] leading-relaxed"
      />

      {message && (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={`mt-5 rounded-xl border px-4 py-3 text-[15px] ${
            message.tone === "error" ? "border-[#e4a9b1] bg-[#f7dcdf] text-[#87192b]" : "border-[#a9cdb7] bg-[#e3efe6] text-[#245a3e]"
          }`}
        >
          {message.text}
        </p>
      )}
      {dirty && !message && sentOnce && <p className="mt-5 text-sm text-ink-soft">{c.unsent}</p>}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-gold text-[15px]" disabled={sending}>
          {sending ? c.sending : sentOnce ? c.update : c.send}
        </button>
      </div>
      <p className="mt-6 border-t border-gold-600/25 pt-4 text-xs leading-relaxed text-ink-soft">
        Sent with BriefReady. Phone numbers, emails and similar details are hidden before your answers are saved. Answers are kept
        for 30 days.
      </p>
    </form>
  );
}
