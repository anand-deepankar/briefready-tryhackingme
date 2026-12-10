"use client";

import { useState } from "react";
import type { Label } from "@/lib/types";

const BADGE: Record<Label, { text: string; icon: string; cls: string }> = {
  confirmed: { text: "Confirmed", icon: "✓", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  unclear: { text: "Unclear", icon: "?", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  missing: { text: "Missing", icon: "–", cls: "bg-rose-50 text-rose-800 ring-rose-200" },
};

export function LabelBadge({ label, className = "" }: { label: Label; className?: string }) {
  const b = BADGE[label];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ring-1 ring-inset ${b.cls} ${className}`}
    >
      <span aria-hidden="true">{b.icon}</span>
      {b.text}
    </span>
  );
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function CopyButton({
  getText,
  label,
  primary = false,
  onCopied,
}: {
  getText: () => string;
  label: string;
  primary?: boolean;
  onCopied?: (message: string) => void;
}) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  return (
    <button
      type="button"
      onClick={async () => {
        const ok = await writeClipboard(getText());
        setState(ok ? "done" : "fail");
        onCopied?.(ok ? `${label}: copied to clipboard` : "Copy failed. Select the text and copy it manually.");
        setTimeout(() => setState("idle"), 1800);
      }}
      className={
        primary
          ? "rounded-lg bg-indigo-700 px-3 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
          : "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
      }
    >
      {state === "done" ? "✓ Copied" : state === "fail" ? "Copy failed" : label}
    </button>
  );
}

export function IconButton({
  onClick,
  label,
  children,
  disabled,
}: {
  onClick: () => void;
  label: string;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      disabled={disabled}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-indigo-700"
    >
      {children}
    </button>
  );
}

/** A textarea that grows with its content. */
export function AutoTextarea({
  value,
  onChange,
  ariaLabel,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <textarea
      value={value}
      aria-label={ariaLabel}
      rows={1}
      onChange={(e) => onChange(e.target.value)}
      ref={(el) => {
        if (el) {
          el.style.height = "auto";
          el.style.height = `${el.scrollHeight + 2}px`;
        }
      }}
      onInput={(e) => {
        const el = e.currentTarget;
        el.style.height = "auto";
        el.style.height = `${el.scrollHeight + 2}px`;
      }}
      className={`w-full resize-none rounded-md border border-transparent bg-transparent px-2 py-1 text-sm leading-relaxed ${/\btext-(slate|rose|emerald|amber)-/.test(className) ? "" : "text-slate-800"} hover:border-slate-200 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100 ${className}`}
    />
  );
}
