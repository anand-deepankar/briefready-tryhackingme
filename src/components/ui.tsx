"use client";

import { useState } from "react";
import type { Label } from "@/lib/types";

type Tone = "dark" | "light";

const BADGE: Record<Label, { text: string; icon: string; dark: string; light: string }> = {
  confirmed: {
    text: "Confirmed",
    icon: "✓",
    dark: "bg-[#3f7d5c]/25 text-[#b5e6c9] ring-[#5fa07d]/50",
    light: "bg-[#e3efe6] text-[#245a3e] ring-[#a9cdb7]",
  },
  unclear: {
    text: "Unclear",
    icon: "?",
    dark: "bg-[#b86b12]/25 text-[#f8cb86] ring-[#d58a2c]/50",
    light: "bg-[#fbebd2] text-[#7f4706] ring-[#ebc58c]",
  },
  missing: {
    text: "Missing",
    icon: "–",
    dark: "bg-[#a3283a]/30 text-[#f7b3bd] ring-[#c94b5d]/50",
    light: "bg-[#f7dcdf] text-[#87192b] ring-[#e4a9b1]",
  },
};

export function LabelBadge({ label, tone = "dark", className = "" }: { label: Label; tone?: Tone; className?: string }) {
  const b = BADGE[label];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${b[tone]} ${className}`}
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
  variant = "glass",
  onCopied,
}: {
  getText: () => string;
  label: string;
  variant?: "gold" | "glass" | "ink";
  onCopied?: (message: string) => void;
}) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const cls = variant === "gold" ? "btn-gold text-sm" : variant === "ink" ? "btn-ink text-sm" : "btn-glass text-sm";
  return (
    <button
      type="button"
      onClick={async () => {
        const ok = await writeClipboard(getText());
        setState(ok ? "done" : "fail");
        onCopied?.(ok ? `${label}: copied` : "Copy failed. Select the text and copy it manually.");
        setTimeout(() => setState("idle"), 1800);
      }}
      className={cls}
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
  tone = "dark",
}: {
  onClick: () => void;
  label: string;
  children: React.ReactNode;
  disabled?: boolean;
  tone?: Tone;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      disabled={disabled}
      className={`focus-gold inline-flex h-8 w-8 items-center justify-center rounded-lg disabled:opacity-25 ${
        tone === "dark"
          ? "text-ivory-100/60 hover:bg-white/10 hover:text-gold-200"
          : "text-ink-soft hover:bg-ink/5 hover:text-ink"
      }`}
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
  tone = "dark",
  className = "",
  readOnly = false,
  lang,
}: {
  value: string;
  onChange: (v: string) => void;
  ariaLabel: string;
  tone?: Tone;
  className?: string;
  readOnly?: boolean;
  lang?: string;
}) {
  const toneCls = readOnly
    ? "cursor-default"
    : tone === "dark"
      ? "hover:border-gold-300/25 focus:border-gold-300/70 focus:bg-black/20 focus:ring-gold-300/20"
      : "hover:border-gold-600/30 focus:border-gold-600 focus:bg-white focus:ring-gold-400/30";
  const colour = /\btext-(\[|ink|ivory|gold)/.test(className) ? "" : tone === "dark" ? "text-ivory-100" : "text-ink";
  return (
    <textarea
      value={value}
      aria-label={ariaLabel}
      readOnly={readOnly}
      lang={lang}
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
      className={`w-full resize-none rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm leading-relaxed focus:outline-none focus:ring-2 ${colour} ${toneCls} ${className}`}
    />
  );
}
