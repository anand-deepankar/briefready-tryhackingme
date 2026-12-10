"use client";

import { useEffect, useMemo, useRef } from "react";
import type { ReviewItem } from "@/lib/types";

interface Segment {
  start: number;
  end: number;
  items: ReviewItem[];
}

/** Splits the request at every highlight boundary so overlapping highlights render cleanly. */
function segment(text: string, items: ReviewItem[]): Segment[] {
  const spans = items.filter((i) => i.span && i.label !== "missing");
  const cuts = new Set<number>([0, text.length]);
  for (const it of spans) {
    cuts.add(Math.max(0, Math.min(text.length, it.span![0])));
    cuts.add(Math.max(0, Math.min(text.length, it.span![1])));
  }
  const points = [...cuts].sort((a, b) => a - b);
  const out: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (end <= start) continue;
    const covering = spans.filter((it) => it.span![0] <= start && end <= it.span![1]);
    // Unclear wins over confirmed where they overlap, so vague words always stand out.
    covering.sort((a, b) => (a.label === "unclear" ? -1 : 0) - (b.label === "unclear" ? -1 : 0));
    out.push({ start, end, items: covering });
  }
  return out;
}

export function OriginalText({
  text,
  items,
  selectedId,
  onSelect,
}: {
  text: string;
  items: ReviewItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const segments = useMemo(() => segment(text, items), [text, items]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedId) return;
    const el = containerRef.current?.querySelector<HTMLElement>(`[data-ids~="${selectedId}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  return (
    <div
      ref={containerRef}
      className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words font-display text-[21px] leading-[1.85] text-ink"
    >
      {segments.map((seg) => {
        const piece = text.slice(seg.start, seg.end);
        if (!seg.items.length) return <span key={seg.start}>{piece}</span>;
        const top = seg.items[0];
        const selected = seg.items.some((i) => i.id === selectedId);
        const cls =
          top.label === "unclear"
            ? "bg-[#fbe3b5] decoration-[#b86b12] decoration-wavy underline underline-offset-[5px]"
            : "bg-[#d9ebdd] decoration-[#3f7d5c] underline underline-offset-[5px]";
        return (
          <mark
            key={seg.start}
            role="button"
            tabIndex={0}
            data-ids={seg.items.map((i) => i.id).join(" ")}
            aria-label={`${top.label === "unclear" ? "Unclear" : "Confirmed"}: ${piece}. Show this point in the review.`}
            onClick={() => onSelect(top.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(top.id);
              }
            }}
            className={`cursor-pointer rounded px-0.5 text-inherit transition-shadow ${cls} ${
              selected ? "shadow-[0_0_0_2px_#9c7428]" : ""
            } focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#9c7428]`}
          >
            {piece}
          </mark>
        );
      })}
    </div>
  );
}
