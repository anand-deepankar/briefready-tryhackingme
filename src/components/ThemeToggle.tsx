"use client";

import { useEffect, useState } from "react";

const KEY = "briefready:theme";

/** Switches between the mahogany (dark) and ivory (light) themes. The choice is kept in this browser. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<"dark" | "light" | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark"), 0);
    return () => clearTimeout(t);
  }, []);
  if (!theme) return <span className="h-9 w-9" aria-hidden="true" />;
  const next = theme === "light" ? "dark" : "light";
  return (
    <button
      type="button"
      onClick={() => {
        if (next === "light") document.documentElement.dataset.theme = "light";
        else delete document.documentElement.dataset.theme;
        try {
          localStorage.setItem(KEY, next);
        } catch {
          // The theme still changes for this visit.
        }
        setTheme(next);
      }}
      aria-label={next === "light" ? "Switch to the light theme" : "Switch to the dark theme"}
      title={next === "light" ? "Light theme" : "Dark theme"}
      className="btn-glass h-9 w-9 !p-0"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        {next === "light" ? (
          <>
            <circle cx="12" cy="12" r="4.2" />
            <path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" />
          </>
        ) : (
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" strokeLinejoin="round" />
        )}
      </svg>
    </button>
  );
}

/** Runs before the page paints, so a saved light theme doesn't flash dark first. */
export const THEME_SCRIPT = `try{if(localStorage.getItem('${KEY}')==='light')document.documentElement.dataset.theme='light'}catch(e){}`;
