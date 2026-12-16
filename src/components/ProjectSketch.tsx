"use client";

import { useMemo } from "react";
import { buildSketch, type FeatureType, type SketchFeature, type SketchModel } from "@/lib/sketch";
import type { ProjectType, ReviewItem } from "@/lib/types";

const OPEN = "bg-[repeating-linear-gradient(135deg,rgb(201_160_78/0.16)_0_6px,transparent_6px_12px)] border border-dashed border-gold-600/50";

/** A hatched block for something the client hasn't confirmed. */
function Open({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div className={`flex items-center justify-center rounded-md px-2 py-2 text-center text-[11px] font-semibold text-gold-700 ${OPEN} ${className}`}>
      {label}: to be confirmed
    </div>
  );
}

function Line({ w = "w-full", tone = "bg-ink/15" }: { w?: string; tone?: string }) {
  return <div className={`h-1.5 rounded-full ${tone} ${w}`} />;
}

/** Tiny wireframe drawings for each kind of feature. */
function FeatureArt({ type }: { type: FeatureType }) {
  switch (type) {
    case "menu":
    case "pricing":
      return (
        <div className="space-y-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center justify-between gap-2">
              <Line w="w-2/3" />
              <div className="h-1.5 w-6 rounded-full bg-gold-600/50" />
            </div>
          ))}
        </div>
      );
    case "ordering":
    case "cart":
    case "subscription":
      return (
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded bg-ink/10" />
          <div className="flex-1 space-y-1">
            <Line w="w-3/4" />
            <Line w="w-1/3" />
          </div>
          <div className="rounded bg-gold-500 px-2 py-1 text-[9px] font-bold text-[#2a1606]">Add</div>
        </div>
      );
    case "booking":
      return (
        <div className="grid grid-cols-7 gap-0.5">
          {Array.from({ length: 14 }).map((_, i) => (
            <div key={i} className={`h-2.5 rounded-sm ${i === 9 ? "bg-gold-500" : "bg-ink/10"}`} />
          ))}
        </div>
      );
    case "payments":
      return (
        <div className="flex gap-1.5">
          {["UPI", "Card", "Cash"].map((m) => (
            <div key={m} className="rounded border border-ink/20 px-1.5 py-0.5 text-[9px] font-semibold text-ink-soft">
              {m}?
            </div>
          ))}
        </div>
      );
    case "contact":
    case "newsletter":
    case "login":
      return (
        <div className="space-y-1">
          <div className="h-3 rounded border border-ink/20 bg-white" />
          <div className="h-3 rounded border border-ink/20 bg-white" />
          <div className="h-3 w-12 rounded bg-gold-500/80" />
        </div>
      );
    case "gallery":
      return (
        <div className="grid grid-cols-3 gap-1">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="aspect-square rounded-sm bg-ink/10" />
          ))}
        </div>
      );
    case "reviews":
      return <div className="text-[11px] tracking-widest text-gold-600">★★★★☆</div>;
    case "map":
      return (
        <div className="relative h-10 rounded bg-[linear-gradient(90deg,rgb(43_26_20/0.06)_1px,transparent_1px),linear-gradient(rgb(43_26_20/0.06)_1px,transparent_1px)] bg-[size:10px_10px]">
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-sm">📍</span>
        </div>
      );
    case "notifications":
    case "chat":
      return (
        <div className="space-y-1">
          <div className="w-3/4 rounded-md bg-ink/10 p-1">
            <Line w="w-full" />
          </div>
          <div className="ml-auto w-1/2 rounded-md bg-gold-500/30 p-1">
            <Line w="w-full" tone="bg-gold-700/30" />
          </div>
        </div>
      );
    default:
      return (
        <div className="space-y-1">
          <Line w="w-full" />
          <Line w="w-2/3" />
        </div>
      );
  }
}

function FeatureBlock({ f }: { f: SketchFeature }) {
  return (
    <div className="rounded-lg border border-ink/15 bg-white/70 p-2.5">
      <p className="mb-2 text-[11px] font-semibold text-ink">{f.label}</p>
      <FeatureArt type={f.type} />
    </div>
  );
}

function OpenStrip({ model }: { model: SketchModel }) {
  if (!model.open.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {model.open.map((o) => (
        <span key={o} className={`rounded-full px-2.5 py-1 text-[11px] font-semibold text-gold-700 ${OPEN}`}>
          {o}: to be confirmed
        </span>
      ))}
    </div>
  );
}

function WebsiteSketch({ m }: { m: SketchModel }) {
  const brand = m.name ?? "Client’s business";
  return (
    <div className="overflow-hidden rounded-xl border border-ink/20 bg-ivory-50 shadow-[0_18px_40px_-18px_rgb(0_0_0/0.6)]">
      <div className="flex items-center gap-1.5 border-b border-ink/10 bg-ivory-200/70 px-3 py-2">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-2 w-2 rounded-full bg-ink/20" />
        ))}
        <span className="ml-2 truncate rounded bg-white/80 px-2 py-0.5 text-[10px] text-ink-soft">web address: to be confirmed</span>
      </div>
      <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-4 py-2.5">
        <span className="font-display text-lg font-semibold text-ink">{brand}</span>
        {m.sections ? (
          <span className="flex flex-wrap justify-end gap-x-3 gap-y-1 text-[11px] text-ink-soft">
            {m.sections.map((s) => (
              <span key={s}>{s}</span>
            ))}
          </span>
        ) : m.sizeNote ? (
          <span className="text-[11px] text-ink-soft">{m.sizeNote}</span>
        ) : (
          <Open label="Pages" className="py-1" />
        )}
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-[1.2fr_1fr]">
        <div className="space-y-2">
          <p className="font-display text-2xl font-semibold leading-tight text-ink">{m.deliverable ?? "Website"}</p>
          {m.style.confirmed ? (
            <p className="text-xs text-ink-soft">Style: {m.style.confirmed}</p>
          ) : (
            <Open label={m.style.vague.length ? `Look (“${m.style.vague.join("”, “")}”)` : "Look and feel"} className="justify-start" />
          )}
          {m.kind === "store" || m.features.some((f) => f.type === "ordering") ? (
            <div className="inline-block rounded-md bg-gold-500 px-3 py-1.5 text-[11px] font-bold text-[#2a1606]">
              {m.kind === "store" ? "Shop now" : "Order now"}
            </div>
          ) : null}
        </div>
        {m.content ? (
          <div className="flex min-h-[88px] items-center justify-center rounded-lg bg-ink/10 p-2 text-center text-[11px] font-semibold text-ink-soft">
            {m.content}
          </div>
        ) : (
          <Open label="Photos and text" className="min-h-[88px]" />
        )}
      </div>
      <div className="grid gap-2.5 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">
        {m.features.length ? m.features.map((f) => <FeatureBlock key={f.label} f={f} />) : <Open label="Features" className="sm:col-span-2 lg:col-span-3" />}
      </div>
      {m.sizeNote && <p className="px-4 pb-3 text-[11px] text-ink-soft">{m.sizeNote}</p>}
      <div className="border-t border-ink/10 bg-ivory-200/50 px-4 py-2 text-[10px] text-ink-soft">
        {brand} · footer
        {m.platforms ? ` · works on ${m.platforms.toLowerCase()}` : ""}
      </div>
    </div>
  );
}

function Phone({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="w-[150px] shrink-0 rounded-[22px] border-[5px] border-ink/80 bg-ivory-50 p-2 shadow-[0_18px_30px_-14px_rgb(0_0_0/0.7)]">
      <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-ink/30" />
      <p className="mb-2 text-[11px] font-bold text-ink">{title}</p>
      <div className="min-h-[170px] space-y-2">{children}</div>
    </div>
  );
}

function AppSketch({ m }: { m: SketchModel }) {
  const screens = m.features.slice(0, 3);
  return (
    <div>
      <div className="flex gap-4 overflow-x-auto pb-2">
        <Phone title={m.name ?? "Home"}>
          <Line w="w-3/4" />
          <Line w="w-1/2" />
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {(screens.length ? screens : [{ label: "?", type: "generic" as const }]).map((s) => (
              <div key={s.label} className="rounded-md bg-ink/10 p-1.5 text-[9px] font-semibold text-ink-soft">
                {s.label}
              </div>
            ))}
          </div>
          {!m.style.confirmed && <Open label="Look" className="text-[9px]" />}
        </Phone>
        {screens.map((s) => (
          <Phone key={s.label} title={s.label}>
            <FeatureArt type={s.type} />
            <Line w="w-2/3" />
            <Line w="w-1/2" />
          </Phone>
        ))}
        {!screens.length && (
          <Phone title="Screens">
            <Open label="Screens" className="h-[150px]" />
          </Phone>
        )}
      </div>
      <p className="mt-2 text-[11px] text-ink-soft">Platforms: {m.platforms ?? "to be confirmed"}</p>
    </div>
  );
}

function DesignSketch({ m }: { m: SketchModel }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {m.designPieces.map((p) => (
        <div key={p} className="rounded-xl border border-ink/20 bg-ivory-50 p-4 shadow-[0_18px_40px_-18px_rgb(0_0_0/0.6)]">
          <p className="mb-3 text-xs font-semibold text-ink">{p}</p>
          {/logo/i.test(p) ? (
            <div className="flex items-center gap-3">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-gold-600/60 font-display text-xl text-gold-700">
                {(m.name ?? "Aa").slice(0, 2)}
              </div>
              <div className="flex-1 space-y-1.5">
                <div className="font-display text-lg text-ink">{m.name ?? "Business name"}</div>
                <Line w="w-1/2" />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-center font-display text-lg text-ink">{m.name ?? "Title"}</div>
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center justify-between gap-2">
                  <Line w="w-2/3" />
                  <div className="h-1.5 w-6 rounded-full bg-gold-600/50" />
                </div>
              ))}
            </div>
          )}
          <div className="mt-3">
            {m.style.confirmed ? (
              <p className="text-[11px] text-ink-soft">Style: {m.style.confirmed}</p>
            ) : (
              <Open label={m.style.vague.length ? `Style (“${m.style.vague.join("”, “")}”)` : "Style"} />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProjectSketch({ items, request, projectType }: { items: ReviewItem[]; request: string; projectType: ProjectType }) {
  const model = useMemo(() => buildSketch(items, request, projectType), [items, request, projectType]);
  return (
    <section aria-labelledby="sketch-h" className="glass reveal-lg mt-6 rounded-2xl p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="sketch-h" className="font-display text-3xl font-semibold text-ivory-50">
            How the project might look
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-ivory-100/70">
            A rough sketch built only from the confirmed details. It isn’t a design. Hatched blocks are decisions the client
            still has to make, and they fill in as you confirm points above.
          </p>
        </div>
      </div>
      <div className="paper rounded-2xl p-3 sm:p-5">
        {model.kind === "app" ? (
          <AppSketch m={model} />
        ) : model.kind === "design" ? (
          <DesignSketch m={model} />
        ) : model.kind === "unknown" ? (
          <Open label="What is being built" className="min-h-[140px] text-sm" />
        ) : (
          <WebsiteSketch m={model} />
        )}
        <OpenStrip model={model} />
      </div>
    </section>
  );
}
