"use client";

import { useRef } from "react";
import { LabelBadge } from "./ui";

/**
 * The hero's 3D stack: the client's request on paper in front, the draft brief
 * and the client questions as glass sheets behind it. Tilts with the pointer.
 */
export function Dossier() {
  const stage = useRef<HTMLDivElement>(null);

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    stage.current?.style.setProperty("--tx", `${(x * 14).toFixed(2)}deg`);
    stage.current?.style.setProperty("--ty", `${(-y * 10).toFixed(2)}deg`);
  }
  function onLeave() {
    stage.current?.style.setProperty("--tx", "0deg");
    stage.current?.style.setProperty("--ty", "0deg");
  }

  return (
    <div
      className="dossier relative mx-auto h-[470px] w-full max-w-[460px] select-none"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      aria-hidden="true"
    >
      <div ref={stage} className="dossier-stage absolute inset-x-2 top-10 h-[230px]">
        {/* Back: questions */}
        <div className="sheet sheet-3 glass flex flex-col justify-end p-5">
          <p className="font-display text-xl font-semibold text-gold-200">Questions for the client</p>
          <ol className="mt-2 space-y-1 text-[13px] text-ivory-100/80">
            <li>1. What date does this need to be live?</li>
            <li>2. Which pages do you need?</li>
          </ol>
        </div>
        {/* Middle: the brief */}
        <div className="sheet sheet-2 glass flex flex-col justify-end p-5">
          <p className="font-display text-xl font-semibold text-gold-200">Draft brief</p>
          <dl className="mt-2 grid grid-cols-[96px_1fr] gap-y-1 text-[13px]">
            <dt className="text-ivory-100/60">Deliverable</dt>
            <dd className="text-ivory-100">Website</dd>
            <dt className="text-ivory-100/60">Deadline</dt>
            <dd className="text-[#f8cb86]">To be confirmed</dd>
          </dl>
        </div>
        {/* Front: the client's words */}
        <div className="sheet sheet-1 paper p-5">
          <p className="text-xs font-semibold text-ink-soft">From the client</p>
          <p className="mt-2 font-display text-[28px] font-semibold leading-tight text-ink">
            “Build a{" "}
            <span className="rounded bg-[#fbe3b5] px-1 underline decoration-[#b86b12] decoration-wavy underline-offset-4">
              modern
            </span>{" "}
            <span className="rounded bg-[#d9ebdd] px-1 underline decoration-[#3f7d5c] underline-offset-4">website</span>{" "}
            <span className="rounded bg-[#fbe3b5] px-1 underline decoration-[#b86b12] decoration-wavy underline-offset-4">
              quickly
            </span>
            ”
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            <LabelBadge label="confirmed" tone="light" />
            <LabelBadge label="unclear" tone="light" />
            <LabelBadge label="missing" tone="light" />
          </div>
        </div>
      </div>
      {/* Gold glow under the stack */}
      <div className="pointer-events-none absolute inset-x-16 bottom-6 h-10 rounded-full bg-gold-500/25 blur-2xl" />
    </div>
  );
}
