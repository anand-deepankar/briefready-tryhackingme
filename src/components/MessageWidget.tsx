"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CopyButton } from "./ui";

export const OWNER_EVENT = "briefready:owner";
const DEMO_CLIENT_KEY = "briefready:demo-client";
const THREAD_KEY = "briefready:thread";

interface Msg {
  id: string;
  from: "client" | "owner";
  text: string;
  at: number;
}
interface ClientThread {
  id: string;
  name: string;
  entryTitle: string | null;
  messages: Msg[];
  unreadForClient: number;
}
interface Summary {
  id: string;
  name: string;
  contact: string;
  entryTitle: string | null;
  updatedAt: number;
  unreadForOwner: number;
  last: Msg | null;
  demo?: boolean;
}
interface OwnerThread extends Omit<Summary, "last"> {
  messages: Msg[];
}
interface ContactInfo {
  whatsapp: string | null;
  email: string | null;
}

function readLocal<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function writeLocal(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: the conversation still works for this visit.
  }
}

function when(ts: number): string {
  return new Date(ts).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** Turns what the client typed as contact details into tap-to-contact links for the owner. */
function contactLinks(contact: string): { label: string; href: string }[] {
  const links: { label: string; href: string }[] = [];
  const email = contact.match(/[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+/)?.[0];
  if (email) links.push({ label: "Email", href: `mailto:${email}` });
  const digits = contact.replace(/[^\d+]/g, "");
  if (/\d{10,13}/.test(digits.replace(/\+/g, ""))) {
    const plain = digits.replace(/\+/g, "");
    const wa = plain.length === 10 ? `91${plain}` : plain;
    links.push({ label: "Call", href: `tel:${digits}` });
    links.push({ label: "WhatsApp", href: `https://wa.me/${wa}` });
  }
  return links;
}

function Bubbles({ messages, mine }: { messages: Msg[]; mine: "client" | "owner" }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a promise from scrollIntoView, and React
    // would treat a returned value as a cleanup function.
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);
  return (
    <div className="flex-1 space-y-2 overflow-y-auto px-1 py-2" aria-live="polite">
      {messages.map((m) => (
        <div key={m.id} className={`flex ${m.from === mine ? "justify-end" : "justify-start"}`}>
          <div
            className={`max-w-[82%] rounded-2xl px-3 py-2 text-sm leading-snug ${
              m.from === mine
                ? "rounded-br-md bg-gradient-to-b from-gold-200 to-gold-400 text-[#2a1606]"
                : "rounded-bl-md border border-gold-300/20 bg-white/8 text-ivory-50"
            }`}
          >
            <p className="whitespace-pre-wrap break-words">{m.text}</p>
            <p className={`mt-1 text-[10px] ${m.from === mine ? "text-[#2a1606]/60" : "text-ivory-100/50"}`}>
              {m.from === "owner" ? "Owner" : "Client"} · {when(m.at)}
            </p>
          </div>
        </div>
      ))}
      <div ref={end} />
    </div>
  );
}

function Composer({ onSend, placeholder }: { onSend: (text: string) => Promise<boolean>; placeholder: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim() || busy) return;
        setBusy(true);
        if (await onSend(text.trim())) setText("");
        setBusy(false);
      }}
      className="flex items-end gap-2 border-t border-gold-300/15 pt-2"
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 2000))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        rows={2}
        placeholder={placeholder}
        aria-label="Your message"
        className="field-dark min-w-0 flex-1 resize-none px-3 py-2 text-sm"
      />
      <button type="submit" disabled={busy || !text.trim()} className="btn-gold px-3.5 py-2 text-sm disabled:opacity-50">
        Send
      </button>
    </form>
  );
}

export function MessageWidget() {
  const [open, setOpen] = useState(false);
  // "owner" = shows the inbox: the owner, or the demo owner (who sees the demo inbox only).
  const [owner, setOwner] = useState(false);
  const [role, setRole] = useState<"owner" | "demo" | null>(null);
  // Demo mode for a client: messages go to the demo inbox (turned on by visiting /?demo).
  const [demoClient, setDemoClient] = useState(false);
  const [contact, setContact] = useState<ContactInfo>({ whatsapp: null, email: null });
  const [error, setError] = useState<string | null>(null);
  // Client side
  const [mine, setMine] = useState<{ threadId: string; token: string } | null>(null);
  const [thread, setThread] = useState<ClientThread | null>(null);
  const [form, setForm] = useState({ name: "", contact: "", text: "", website: "" });
  const [aboutEntry, setAboutEntry] = useState(true);
  const [entry, setEntry] = useState<{ id: string } | null>(null);
  // Owner side
  const [inbox, setInbox] = useState<Summary[]>([]);
  const [unread, setUnread] = useState(0);
  const [openThread, setOpenThread] = useState<OwnerThread | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const refreshOwner = useCallback(async () => {
    try {
      const r = await fetch("/api/owner", { cache: "no-store" });
      const d = (await r.json()) as { owner?: boolean; role?: "owner" | "demo" | null; contact?: ContactInfo };
      setRole(d.role ?? (d.owner ? "owner" : null));
      setOwner(Boolean(d.role ?? d.owner));
      if (d.contact) setContact(d.contact);
    } catch {
      // ignore
    }
  }, []);

  const loadMine = useCallback(async (ref: { threadId: string; token: string } | null) => {
    if (!ref) return;
    try {
      const r = await fetch(`/api/messages?thread=${ref.threadId}&token=${encodeURIComponent(ref.token)}`, { cache: "no-store" });
      if (r.status === 404) {
        writeLocal(THREAD_KEY, null);
        setMine(null);
        setThread(null);
        return;
      }
      const d = (await r.json()) as { thread?: ClientThread };
      if (d.thread) setThread(d.thread);
    } catch {
      // offline for a moment
    }
  }, []);

  const loadInbox = useCallback(async () => {
    try {
      const r = await fetch("/api/messages", { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { threads: Summary[]; unread: number };
      setInbox(d.threads);
      setUnread(d.unread);
    } catch {
      // ignore
    }
  }, []);

  // Start-up: who is this, and do they already have a conversation?
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      // "Continue on another device" link: #chat=<thread>.<token> (after the #, so it never reaches the server's logs).
      const m = window.location.hash.match(/^#chat=([a-z0-9]{16})\.([A-Za-z0-9_-]{16,100})$/);
      if (m) {
        writeLocal(THREAD_KEY, { threadId: m[1], token: m[2] });
        history.replaceState(null, "", window.location.pathname + window.location.search);
        setOpen(true);
      }
      if (new URLSearchParams(window.location.search).has("demo")) writeLocal(DEMO_CLIENT_KEY, true);
      setDemoClient(readLocal<boolean>(DEMO_CLIENT_KEY) === true);
      setMine(readLocal<{ threadId: string; token: string }>(THREAD_KEY));
      void refreshOwner();
    });
    const onOwner = (e: Event) => {
      const r = (e as CustomEvent<"owner" | "demo" | null>).detail;
      setRole(r);
      setOwner(Boolean(r));
    };
    window.addEventListener(OWNER_EVENT, onOwner);
    return () => {
      cancelled = true;
      window.removeEventListener(OWNER_EVENT, onOwner);
    };
  }, [refreshOwner]);

  // Live updates: faster while the panel is open, slower in the background (for the badge).
  useEffect(() => {
    const tick = () => (owner ? loadInbox() : loadMine(mine));
    void Promise.resolve().then(tick);
    const t = setInterval(tick, open ? 10_000 : 60_000);
    return () => clearInterval(t);
  }, [owner, mine, open, loadInbox, loadMine]);

  // Keep an open owner conversation fresh.
  useEffect(() => {
    if (!owner || !openThread || !open) return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/messages/${openThread.id}`, { cache: "no-store" });
      if (r.ok) setOpenThread(((await r.json()) as { thread: OwnerThread }).thread);
    }, 10_000);
    return () => clearInterval(t);
  }, [owner, openThread, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    setError(null);
    if (next) {
      void refreshOwner();
      const saved = readLocal<{ entryId?: string | null }>("briefready:v1");
      setEntry(saved?.entryId ? { id: saved.entryId } : null);
      setTimeout(() => panelRef.current?.querySelector<HTMLElement>("input, textarea, button")?.focus(), 60);
    }
  }

  async function startConversation(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const r = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, entryId: aboutEntry && entry ? entry.id : null, demo: demoClient }),
    });
    const d = (await r.json().catch(() => ({}))) as { thread?: ClientThread; threadId?: string; token?: string; error?: string };
    if (!r.ok || !d.thread) {
      setError(d.error ?? "The message didn’t send. Try again.");
      return;
    }
    if (d.threadId && d.token) {
      const ref = { threadId: d.threadId, token: d.token };
      writeLocal(THREAD_KEY, ref);
      setMine(ref);
    }
    setThread(d.thread);
    setForm({ name: "", contact: "", text: "", website: "" });
  }

  async function sendMine(text: string): Promise<boolean> {
    if (!mine) return false;
    const r = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, threadId: mine.threadId, token: mine.token }),
    });
    const d = (await r.json().catch(() => ({}))) as { thread?: ClientThread; error?: string };
    if (!r.ok || !d.thread) {
      setError(d.error ?? "The message didn’t send. Try again.");
      return false;
    }
    setThread(d.thread);
    return true;
  }

  async function openOwnerThread(id: string) {
    const r = await fetch(`/api/messages/${id}`, { cache: "no-store" });
    if (!r.ok) return setError("That conversation couldn’t be opened.");
    setOpenThread(((await r.json()) as { thread: OwnerThread }).thread);
    setConfirmDelete(false);
    void loadInbox();
  }

  async function reply(text: string): Promise<boolean> {
    if (!openThread) return false;
    const r = await fetch(`/api/messages/${openThread.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!r.ok) {
      setError("The reply didn’t send. Try again.");
      return false;
    }
    setOpenThread(((await r.json()) as { thread: OwnerThread }).thread);
    void loadInbox();
    return true;
  }

  async function removeThread() {
    if (!openThread) return;
    await fetch(`/api/messages/${openThread.id}`, { method: "DELETE" });
    setOpenThread(null);
    void loadInbox();
  }

  const badge = owner ? unread : thread?.unreadForClient ?? 0;

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="message-panel"
        className="btn-gold fixed bottom-4 right-4 z-30 gap-2 rounded-full px-3.5 py-3 text-sm shadow-[0_12px_30px_-8px_rgb(0_0_0/0.8)] sm:px-4 sm:py-2.5"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" strokeLinejoin="round" />
        </svg>
        {/* On phones the button is an icon, so it covers less of the page. */}
        <span className="sr-only sm:not-sr-only">{owner ? "Messages" : "Message us"}</span>
        {badge > 0 && (
          <span className="ml-0.5 rounded-full bg-[#a3283a] px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
            {badge}
            <span className="sr-only"> unread</span>
          </span>
        )}
      </button>

      {open && (
        <div
          id="message-panel"
          ref={panelRef}
          role="dialog"
          aria-label={owner ? "Messages from clients" : "Message the owner"}
          className="glass fixed bottom-20 right-4 z-30 flex max-h-[min(640px,78vh)] w-[min(400px,calc(100vw-2rem))] flex-col rounded-2xl bg-mahogany-900/85 p-4"
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-semibold text-ivory-50">
                {owner ? (openThread ? openThread.name : role === "demo" ? "Demo inbox" : "Messages") : "Message the owner"}
              </h2>
              {role === "demo" && !openThread && (
                <div className="mt-1 text-xs leading-relaxed text-ivory-100/65">
                  <p>
                    Only messages sent in demo mode or about a demo request show here, never real clients’ messages. To try it,
                    open this link in a private window and send a message:
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <code className="rounded bg-black/20 px-1.5 py-0.5 text-ivory-50">{typeof window !== "undefined" ? `${window.location.origin}/?demo` : "/?demo"}</code>
                    <CopyButton label="Copy link" getText={() => `${window.location.origin}/?demo`} />
                  </div>
                </div>
              )}
              {!owner && (
                <p className="text-xs text-ivory-100/65">
                  Private: only you and the owner can see this conversation.
                </p>
              )}
              {owner && openThread && (
                <p className="text-xs text-ivory-100/65">
                  {openThread.contact}
                  {openThread.entryTitle ? `, about “${openThread.entryTitle}”` : ""}
                </p>
              )}
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close messages" className="btn-glass h-8 w-8 shrink-0 p-0">
              ✕
            </button>
          </div>

          {error && (
            <p role="alert" className="mb-2 rounded-lg border border-[#c94b5d]/50 bg-[#a3283a]/25 px-3 py-1.5 text-xs text-[#ffd5db]">
              {error}
            </p>
          )}

          {/* ---------------- Owner: inbox and conversations ---------------- */}
          {owner && !openThread && (
            <ul className="-mx-1 flex-1 space-y-2 overflow-y-auto px-1">
              {inbox.length === 0 && (
                <li className="rounded-xl border border-dashed border-gold-300/25 p-3 text-sm text-ivory-100/60">
                  No messages yet. When a client writes, it appears here.
                </li>
              )}
              {inbox.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => openOwnerThread(t.id)}
                    className="glass-soft focus-gold w-full rounded-xl p-3 text-left hover:bg-white/10"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-ivory-50">{t.name}</span>
                      {t.demo && role === "owner" && (
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-ivory-100/75">Demo</span>
                      )}
                      {t.unreadForOwner > 0 && (
                        <span className="rounded-full bg-[#a3283a] px-1.5 py-0.5 text-[11px] font-bold text-white">
                          {t.unreadForOwner} new
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-ivory-100/60">
                      {t.contact}
                      {t.entryTitle ? `, about “${t.entryTitle}”` : ""}
                    </span>
                    {t.last && (
                      <span className="mt-1 block truncate text-xs text-ivory-100/80">
                        {t.last.from === "owner" ? "You: " : ""}
                        {t.last.text}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {owner && openThread && (
            <>
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                <button type="button" onClick={() => setOpenThread(null)} className="btn-glass px-2.5 py-1 text-xs">
                  ← All messages
                </button>
                {contactLinks(openThread.contact).map((l) => (
                  <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className="btn-glass px-2.5 py-1 text-xs">
                    {l.label}
                  </a>
                ))}
                {confirmDelete ? (
                  <>
                    <button type="button" onClick={removeThread} className="btn-gold px-2.5 py-1 text-xs">
                      Delete
                    </button>
                    <button type="button" onClick={() => setConfirmDelete(false)} className="btn-glass px-2.5 py-1 text-xs">
                      Keep
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmDelete(true)} className="btn-glass ml-auto px-2.5 py-1 text-xs">
                    Delete…
                  </button>
                )}
              </div>
              <Bubbles messages={openThread.messages} mine="owner" />
              <Composer onSend={reply} placeholder="Write a reply" />
            </>
          )}

          {/* ---------------- Client: start or continue a conversation ---------------- */}
          {!owner && demoClient && (
            <p className="mb-2 rounded-lg border border-gold-300/25 bg-white/5 px-3 py-1.5 text-xs text-ivory-100/80">
              Demo mode: your messages go to the demo inbox, not the real owner.{" "}
              <button
                type="button"
                className="underline underline-offset-2 hover:text-gold-200"
                onClick={() => {
                  writeLocal(DEMO_CLIENT_KEY, null);
                  setDemoClient(false);
                }}
              >
                Leave demo mode
              </button>
            </p>
          )}
          {!owner && thread && (
            <>
              {thread.entryTitle && <p className="text-xs text-gold-200">About “{thread.entryTitle}”</p>}
              <Bubbles messages={thread.messages} mine="client" />
              {thread.messages.every((m) => m.from === "client") && (
                <p className="mb-2 text-xs text-ivory-100/60">
                  Sent. The owner will reply here, or contact you directly.
                </p>
              )}
              <Composer onSend={sendMine} placeholder="Write a message" />
              {mine && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ivory-100/60">
                  <CopyButton
                    label="Copy link to continue on another device"
                    getText={() => `${window.location.origin}/#chat=${mine.threadId}.${mine.token}`}
                  />
                  <span>Keep it private: anyone with it can read this conversation.</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  writeLocal(THREAD_KEY, null);
                  setMine(null);
                  setThread(null);
                }}
                className="mt-2 self-start text-xs text-ivory-100/55 underline underline-offset-2 hover:text-gold-200"
              >
                Start a new conversation
              </button>
            </>
          )}

          {!owner && !thread && (
            <form onSubmit={startConversation} className="space-y-2 overflow-y-auto">
              <p className="text-sm text-ivory-100/80">
                Questions about your project? Send a message and the owner will get back to you.
              </p>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Your name"
                aria-label="Your name"
                autoComplete="name"
                className="field-dark w-full px-3 py-2 text-sm"
              />
              <input
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                placeholder="Email or phone (so the owner can reach you)"
                aria-label="Email or phone"
                autoComplete="email"
                required
                className="field-dark w-full px-3 py-2 text-sm"
              />
              <textarea
                value={form.text}
                onChange={(e) => setForm({ ...form, text: e.target.value.slice(0, 2000) })}
                placeholder="Your message"
                aria-label="Your message"
                required
                rows={4}
                className="field-dark w-full resize-none px-3 py-2 text-sm"
              />
              {/* Hidden from people; bots tend to fill it in. */}
              <input
                tabIndex={-1}
                autoComplete="off"
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                aria-hidden="true"
                className="absolute left-[-9999px] h-0 w-0 opacity-0"
                name="website"
              />
              {entry && (
                <label className="flex items-center gap-2 text-xs text-ivory-100/80">
                  <input
                    type="checkbox"
                    checked={aboutEntry}
                    onChange={(e) => setAboutEntry(e.target.checked)}
                    className="h-4 w-4 accent-[#c9a04e]"
                  />
                  This is about the request I’m viewing
                </label>
              )}
              <button type="submit" className="btn-gold w-full py-2 text-sm">
                Send message
              </button>
              {(contact.whatsapp || contact.email) && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-ivory-100/65">
                  <span>Prefer to reach out directly?</span>
                  {contact.whatsapp && (
                    <a
                      href={`https://wa.me/${contact.whatsapp}?text=${encodeURIComponent("Hi! I have a question about my project.")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-glass px-2.5 py-1 text-xs"
                    >
                      WhatsApp
                    </a>
                  )}
                  {contact.email && (
                    <a href={`mailto:${contact.email}`} className="btn-glass px-2.5 py-1 text-xs">
                      Email
                    </a>
                  )}
                </div>
              )}
            </form>
          )}
        </div>
      )}
    </>
  );
}
