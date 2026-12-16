"use client";

import { PROJECT_MAPS } from "@/lib/decisions";
import { PROJECT_TYPES, type ProjectType } from "@/lib/types";

const ICON: Record<ProjectType, string> = {
  website: "M3 5.5h18v13H3zM3 9h18",
  store: "M4 9l1.5-4.5h13L20 9M4 9h16v10H4zM9 13h6",
  app: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2",
  design: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z",
};

/** One-click choice of project type. Changing it re-checks which decisions are missing. */
export function ProjectTypePicker({
  value,
  detected,
  chosenByUser,
  readOnly,
  onChange,
}: {
  value: ProjectType;
  detected: ProjectType;
  chosenByUser: boolean;
  readOnly: boolean;
  onChange: (t: ProjectType) => void;
}) {
  const required = PROJECT_MAPS[value].required.length;
  return (
    <section aria-labelledby="ptype-h" className="glass-soft reveal mb-5 flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-2xl px-4 py-3">
      <div className="min-w-0">
        <h2 id="ptype-h" className="text-sm font-semibold text-ivory-50">
          Project type
        </h2>
        <p className="text-xs text-ivory-100/60">
          {chosenByUser
            ? `Chosen by you (the request reads as ${PROJECT_MAPS[detected].label.toLowerCase()}).`
            : "Detected from the request."}{" "}
          Checks {required} decisions for this kind of project.
        </p>
      </div>
      {readOnly ? (
        <p className="seg-item seg-on ml-auto">{PROJECT_MAPS[value].label}</p>
      ) : (
        <div role="radiogroup" aria-label="Project type" className="seg ml-auto">
          {PROJECT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={value === t}
              onClick={() => value !== t && onChange(t)}
              className={`seg-item ${value === t ? "seg-on" : ""}`}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
                <path d={ICON[t]} />
              </svg>
              {PROJECT_MAPS[t].label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
