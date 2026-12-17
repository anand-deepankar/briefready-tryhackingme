"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { HistorySummary, StorageMode } from "@/lib/history";
import { timeLeft } from "@/lib/session";
import { OWNER_EVENT } from "./MessageWidget";
import { LabelBadge } from "./ui";

export const OPEN_HISTORY_EVENT = "briefready:open-history";

/** Header button. Lives in the server-rendered header, so it talks to the app with an event. */
export function HistoryButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_HISTORY_EVENT))}
      className="btn-glass px-3 py-1.5 text-sm"
    >
      Previous requests
    </button>
  );
}

export type Role = "owner" | "demo" | null;

interface ListResponse {
  entries: HistorySummary[];
  owner: boolean;
  role?: Role;
  ownerConfigured: boolean;
  /** The demo owner account, if this server offers one. Its password is public on purpose. */
  demo?: { password: string } | null;
  storage: StorageMode;
}

/** The demo account box: a one-click sign-in with the password shown. */
export function DemoSignIn({ password, onSignedIn, compact = false }: { password: string; onSignedIn: () => void; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; role?: Role };
      if (!res.ok) throw new Error(json.error ?? "Sign-in failed.");
      window.dispatchEvent(new CustomEvent(OWNER_EVENT, { detail: json.role ?? "demo" }));
      onSignedIn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`rounded-xl border border-gold-300/30 bg-gold-500/10 ${compact ? "px-3 py-2.5" : "p-3"}`}>
      <p className="text-sm font-semibold text-gold-200">Testing BriefReady? Use the demo owner account</p>
      <p className="mt-0.5 text-xs leading-relaxed text-ivory-100/75">
        Password <code className="rounded bg-black/20 px-1.5 py-0.5 font-semibold text-ivory-50">{password}</code>. It can save requests and then
        change, delete and track them, and reply in the demo inbox. It can’t change anyone else’s requests or read real messages.
      </p>
      <button type="button" onClick={go} disabled={busy} className="btn-gold mt-2 px-3 py-1.5 text-sm">
        {busy ? "Signing in…" : "Sign in as the demo owner"}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-[#ffd5db]">
          {error}
        </p>
      )}
    </div>
  );
}

function when(ts: number): string {
  return new Date(ts).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function HistoryModal({
  open,
  onClose,
  onOpen,
  currentId,
  onOwnerChange,
}: {
  open: boolean;
  onClose: () => void;
  onOpen: (id: string) => void;
  currentId: string | null;
  onOwnerChange: (role: Role) => void;
}) {
  const [data, setData] = useState<ListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [password, setPassword] = useState("");
  const [signInError, setSignInError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/requests", { cache: "no-store" });
      const json = (await res.json()) as ListResponse;
      setData(json);
      setLoadedAt(Date.now());
      const role: Role = json.role ?? (json.owner ? "owner" : null);
      onOwnerChange(role);
      window.dispatchEvent(new CustomEvent(OWNER_EVENT, { detail: role }));
      setError(null);
    } catch {
      setError("The history couldn’t be loaded. Check your connection and try again.");
    }
  }, [onOwnerChange]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void load();
    });
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => dialogRef.current?.querySelector<HTMLElement>("input, button")?.focus(), 50);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, load, onClose]);

  if (!open) return null;

  const owner = data?.owner ?? false;
  const role: Role = data?.role ?? (owner ? "owner" : null);
  const canEdit = (e: HistorySummary) => role === "owner" || (role === "demo" && Boolean(e.demo));
  const q = query.trim().toLowerCase();
  const entries = (data?.entries ?? []).filter(
    (e) => !q || e.title.toLowerCase().includes(q) || e.preview.toLowerCase().includes(q),
  );

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setSignInError(null);
    const res = await fetch("/api/owner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      setSignInError(json.error ?? "Sign-in failed.");
      return;
    }
    setPassword("");
    await load();
  }

  async function signOut() {
    await fetch("/api/owner", { method: "DELETE" });
    await load();
  }

  async function remove(id: string) {
    const res = await fetch(`/api/requests/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setError(json.error ?? "That request couldn’t be deleted.");
    }
    setConfirmDelete(null);
    await load();
  }

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-mahogany-950/70 p-3 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-h"
        onClick={(e) => e.stopPropagation()}
        className="glass my-6 w-full max-w-2xl rounded-2xl bg-mahogany-900/80 p-4 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="history-h" className="font-display text-3xl font-semibold text-ivory-50">
              Previous requests
            </h2>
            <p className="mt-1 text-sm text-ivory-100/70">
              {role === "owner"
                ? "You’re signed in as the owner. You can open, change and delete any request."
                : role === "demo"
                  ? "You’re signed in as the demo owner. Requests you save now are marked Demo, and you can change or delete those; the rest stay read-only."
                  : "Anyone can open these and review new requests. Only the owner can change or delete saved ones."}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="btn-glass h-9 w-9 shrink-0 p-0">
            ✕
          </button>
        </div>

        {data?.storage === "temporary" && (
          <p className="mt-3 rounded-lg border border-[#d58a2c]/45 bg-[#b86b12]/20 px-3 py-2 text-xs text-[#fde3b8]">
            Shared storage isn’t connected yet, so this list lives in the server’s memory and can be cleared when the
            server restarts.
          </p>
        )}

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search requests"
          aria-label="Search requests"
          className="field-dark mt-4 w-full px-3 py-2 text-sm"
        />

        {error && (
          <p role="alert" className="mt-3 rounded-lg border border-[#c94b5d]/50 bg-[#a3283a]/25 px-3 py-2 text-sm text-[#ffd5db]">
            {error}
          </p>
        )}

        <ul className="mt-3 max-h-[52vh] space-y-2 overflow-y-auto pr-1">
          {!data && !error && <li className="p-3 text-sm text-ivory-100/60">Loading…</li>}
          {data && entries.length === 0 && (
            <li className="rounded-xl border border-dashed border-gold-300/25 p-4 text-sm text-ivory-100/60">
              {q ? "No requests match that search." : "No requests yet. Review one and it will appear here."}
            </li>
          )}
          {entries.map((e) => (
            <li key={e.id} className={`glass-soft rounded-xl p-3 ${e.id === currentId ? "shadow-[0_0_0_2px_rgb(232_201_122/0.6)]" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpen(e.id)}
                  className="focus-gold min-w-0 flex-1 rounded text-left"
                >
                  <p className="truncate text-[15px] font-semibold text-ivory-50">{e.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-ivory-100/60">“{e.preview}”</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-ivory-100/60">
                    <LabelBadge label="confirmed" /> {e.counts.confirmed}
                    <LabelBadge label="unclear" className="ml-1" /> {e.counts.unclear}
                    <LabelBadge label="missing" className="ml-1" /> {e.counts.missing}
                    <span className="ml-1">· {when(e.createdAt)}</span>
                    {e.demo && <span className="rounded-full bg-white/10 px-2 py-0.5 text-ivory-100/80">Demo</span>}
                    {e.editedByOwner && (
                      <span className="rounded-full bg-gold-500/15 px-2 py-0.5 text-gold-200">{e.demo ? "Updated in the demo" : "Updated by owner"}</span>
                    )}
                  </div>
                  {e.progress && e.progress.total > 0 && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 w-28 overflow-hidden rounded-full bg-mahogany-950/70">
                        <div className="h-full rounded-full bg-gold-400" style={{ width: `${e.progress.percent}%` }} />
                      </div>
                      <span className="text-xs text-ivory-100/70">
                        {e.progress.percent}% done
                        {e.progress.dueAt
                          ? timeLeft(e.progress.dueAt, loadedAt)
                            ? `, ready in ${timeLeft(e.progress.dueAt, loadedAt)}`
                            : ", past the expected date"
                          : ""}
                      </span>
                    </div>
                  )}
                </button>
                {canEdit(e) &&
                  (confirmDelete === e.id ? (
                    <div className="flex shrink-0 flex-col gap-1">
                      <button type="button" onClick={() => remove(e.id)} className="btn-gold px-2.5 py-1 text-xs">
                        Delete
                      </button>
                      <button type="button" onClick={() => setConfirmDelete(null)} className="btn-glass px-2.5 py-1 text-xs">
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(e.id)}
                      aria-label={`Delete “${e.title}”`}
                      className="btn-glass shrink-0 px-2.5 py-1 text-xs"
                    >
                      Delete…
                    </button>
                  ))}
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-4 space-y-3 border-t border-gold-300/15 pt-4">
          {role ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-gold-200">{role === "demo" ? "Signed in as the demo owner" : "Signed in as the owner"}</p>
              <button type="button" onClick={signOut} className="btn-glass px-3 py-1.5 text-sm">
                Sign out
              </button>
            </div>
          ) : (
            <>
              {data?.demo && <DemoSignIn password={data.demo.password} onSignedIn={() => void load()} />}
              {data?.ownerConfigured === false ? (
                !data?.demo && <p className="text-xs text-ivory-100/55">Owner sign-in isn’t set up on this server yet.</p>
              ) : (
            <form onSubmit={signIn} className="flex flex-wrap items-center gap-2">
              <label htmlFor="owner-pw" className="text-sm text-ivory-100/75">
                Owner?
              </label>
              <input
                id="owner-pw"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Owner password"
                className="field-dark min-w-0 flex-1 px-3 py-1.5 text-sm"
              />
              <button type="submit" className="btn-gold px-3 py-1.5 text-sm">
                Sign in
              </button>
              {signInError && (
                <p role="alert" className="w-full text-xs text-[#ffd5db]">
                  {signInError}
                </p>
              )}
            </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
