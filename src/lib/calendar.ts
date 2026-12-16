import * as chrono from "chrono-node";
import type { ReviewItem } from "./types";

const EXPLICIT = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/i;

/** The delivery date to put in a calendar: the date the owner set, else a confirmed deadline with a real date. */
export function deliveryDate(items: ReviewItem[], dueAt: number | null | undefined, now = new Date()): Date | null {
  if (dueAt) return new Date(dueAt);
  for (const it of items.filter((i) => i.category === "deadline" && i.label === "confirmed")) {
    // Only an explicit date: "in 6 weeks" has no fixed day until someone agrees when the clock starts.
    if (!EXPLICIT.test(it.statement)) continue;
    const d = chrono.strict.parseDate(it.statement, now, { forwardDate: true });
    if (d) return d;
  }
  return null;
}

const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
const nextDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

/** An all-day event on Google Calendar. */
export function googleCalendarUrl(title: string, date: Date, details: string): string {
  const p = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${ymd(date)}/${ymd(nextDay(date))}`, details });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");

/** The same event as an .ics file for Apple Calendar, Outlook and others. */
export function icsFile(title: string, date: Date, details: string, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BriefReady//Delivery date//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${ymd(date)}-${stamp}@briefready`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(date)}`,
    `DTEND;VALUE=DATE:${ymd(nextDay(date))}`,
    `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(details)}`,
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
