import * as chrono from "chrono-node";
import type { CategoryId, Label } from "./types";

/** A finding from a deterministic rule, before it becomes a ReviewItem. */
export interface RuleFinding {
  category: CategoryId;
  label: Exclude<Label, "missing">;
  statement: string;
  start: number;
  end: number;
  reason: string;
}

export { maskContacts } from "./privacy";

// ---------------------------------------------------------------------------
// Keyword rules (used on their own in rules-only mode, and to back up the AI)
// ---------------------------------------------------------------------------

function wordRe(source: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, "giu");
}

const DELIVERABLES: [string, string][] = [
  [
    "e-?commerce (?:web)?site|e-?commerce store|online (?:store|shop)|(?:shopify|woocommerce|woo-?commerce) (?:store|shop|site|website)",
    "Online store (e-commerce site)",
  ],
  ["menu card(?: design)?|menu design", "Menu card design"],
  ["landing page", "Landing page"],
  ["web ?app(?:lication)?", "Web app"],
  ["(?:android and ios|ios and android|android|ios|iphone|mobile) apps?", "Mobile app"],
  ["website|web ?site|site", "Website"],
  ["apps?", "App"],
  ["logo", "Logo"],
  ["dashboard", "Dashboard"],
  ["portal", "Portal"],
  ["chat ?bot", "Chatbot"],
  ["brochure", "Brochure"],
  ["mock-?ups?|ui design|ux design|ui/ux design", "UI design"],
];

const FEATURES: [string, string][] = [
  ["contact form", "Contact form"],
  ["book(?:ing)? appointments?|appointment booking|bookings?|book a (?:table|slot|session)", "Booking"],
  ["online payments?|payments?|upi|pay online|checkout", "Payments"],
  ["order(?:ing)? (?:\\w+ )?online|online order(?:ing|s)?", "Online ordering"],
  ["log ?in|sign ?up|user accounts?|members area", "User accounts / login"],
  ["(?:shopping )?cart", "Shopping cart"],
  ["reminders?|notifications?", "Reminders / notifications"],
  ["blog", "Blog"],
  ["gallery|portfolio", "Gallery / portfolio"],
  ["(?:show|display) (?:our |the )?menu(?! card| design)|menu(?! card| design)", "Menu"],
  ["search", "Search"],
  ["admin panel|admin dashboard|cms", "Admin panel / CMS"],
  ["google maps?|location map|map", "Map"],
  ["customer reviews|reviews section|testimonials?", "Reviews / testimonials"],
  ["newsletter|email sign-?up", "Newsletter sign-up"],
  ["live chat|whatsapp (?:button|chat)", "Chat"],
  ["pricing (?:page|section|table)", "Pricing section"],
  ["faq", "FAQ"],
];

const PLATFORMS: [string, string][] = [
  ["android and ios|ios and android", "Android and iOS"],
  ["android", "Android"],
  ["ios|iphone", "iOS"],
  ["mobile and desktop|desktop and mobile", "Mobile and desktop"],
  ["desktop", "Desktop"],
  ["tablets?", "Tablet"],
];

const CONTENT_RE = wordRe(
  "(?:we(?:'ll| will| shall)|i(?:'ll| will)|[\\p{L}]+ will|client will)\\s+(?:send|provide|share|give|supply)\\s+(?:you\\s+)?(?:the\\s+|our\\s+|all\\s+)?(?:photos|images|pictures|logo|content|text|copy|product (?:data|details|list))(?:\\s+and\\s+(?:the\\s+)?(?:photos|images|pictures|logo|content|text|copy))?",
);

const CONTENT_SOURCE_RE = wordRe(
  "(?:my|our)\\s+(?:insta(?:gram)?|facebook|fb|google drive|drive|website|site|page|catalogue|catalog)\\s+has\\s+(?:the\\s+|our\\s+|some\\s+|all\\s+)?(?:pics|photos|images|pictures|content|videos|product photos)",
);

const CONTENT_FROM_RE = wordRe(
  "(?:copy|content|text|photos|images|pictures|logo|product data)\\s+will\\s+(?:come|be provided|be sent|be shared|be supplied)\\s+(?:from|by)\\s+[^.\\n]+",
);

const CONTENT_CUE = /\b(copy|content|text|photos?|images?|pictures?|logo|assets?)\b/i;

const APPROVAL_RE = wordRe(
  "[\\p{L}.]+(?:\\s[\\p{L}.]+)?\\s+(?:will|shall|is going to)\\s+(?:approve|review|sign off)(?:\\s+(?:the\\s+)?(?:designs?|work|site|app))?",
);

const REVISIONS_RE = wordRe("(?:\\w+|\\d+)\\s+rounds? of (?:revisions?|changes)(?:\\s+included)?");

const HOSTING_RE = wordRe(
  "(?:our |existing |own )?(?:domain(?: name)?|hosting|vercel|aws|godaddy|hostinger|wordpress|shopify)(?: account)?",
);

const PAGE_COUNT_RE = wordRe("\\d+(?:\\s*-\\s*\\d+)?[\\s-]*(?:pages?|screens?|sections?|products?)");

const SECTIONS_RE = wordRe("sections?:\\s*[^.\\n]+");

const CURRENCY = "(?:₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp)";
const AMOUNT = "\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k|lakhs?|lacs?|crores?|thousand)?";
const BUDGET_WORD_RE = new RegExp(
  `budget\\s*(?:is|hai|of|:|=|around|approx\\.?|about|~|roughly)?\\s*(?:around|approx\\.?|about|~|roughly)?\\s*(?:${CURRENCY}\\s?)?\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k|lakhs?|lacs?|thousand)?(?:\\s*(?:-|to)\\s*(?:${CURRENCY}\\s?)?\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k|lakhs?|lacs?|thousand)?)?`,
  "gi",
);

const BUDGET_RE = new RegExp(
  `(?:(?:around|approx\\.?|approximately|about|under|up ?to|upto|max(?:imum)?|roughly|within|~)\\s*)?(?:${CURRENCY}\\s?${AMOUNT}|${AMOUNT}\\s?(?:rupees|rs\\.?|inr|usd|dollars))(?:\\s*(?:-|to)\\s*(?:${CURRENCY}\\s?)?${AMOUNT})?`,
  "gi",
);

function findKeywords(
  text: string,
  table: [string, string][],
  category: CategoryId,
  reason: string,
): RuleFinding[] {
  const out: RuleFinding[] = [];
  const seenStatements = new Set<string>();
  const taken: [number, number][] = [];
  for (const [source, statement] of table) {
    for (const m of text.matchAll(wordRe(source))) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (taken.some(([s, e]) => start < e && s < end)) continue;
      taken.push([start, end]);
      if (seenStatements.has(statement)) continue;
      seenStatements.add(statement);
      out.push({ category, label: "confirmed", statement, start, end, reason });
    }
  }
  return out;
}

function findRegex(
  text: string,
  re: RegExp,
  category: CategoryId,
  statement: (match: string) => string,
  reason: string,
  label: "confirmed" | "unclear" = "confirmed",
): RuleFinding[] {
  const out: RuleFinding[] = [];
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    const raw = m[0].trim();
    if (!raw) continue;
    out.push({ category, label, statement: statement(raw), start, end: start + raw.length, reason });
  }
  return out;
}

const DEADLINE_CUE = /\b(by|before|on|launch|live|deadline|deliver|ready|due|until|go[- ]live|release)\b/i;
const DATE_WORD =
  /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|tonight|week|month|year|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i;

export function findDates(text: string, now: Date = new Date()): RuleFinding[] {
  const out: RuleFinding[] = [];
  for (const r of chrono.parse(text, now, { forwardDate: true })) {
    if (!DATE_WORD.test(r.text)) continue;
    const start = r.index;
    const end = start + r.text.length;
    const explicit = r.start.isCertain("day") && r.start.isCertain("month");
    const sentenceStart = Math.max(text.lastIndexOf(".", start), text.lastIndexOf("\n", start), 0);
    const context = text.slice(sentenceStart, text.indexOf(".", end) >= 0 ? text.indexOf(".", end) : text.length);
    const when = r.text.replace(/^(on|by|before|until)\s+/i, "");
    if (explicit && CONTENT_CUE.test(context) && !/\b(launch|live|deadline|go[- ]live|release)\b/i.test(context)) {
      out.push({
        category: "content",
        label: "confirmed",
        statement: `Content due: ${when}`,
        start,
        end,
        reason: "A date for the client's content is stated.",
      });
    } else if (explicit && DEADLINE_CUE.test(context)) {
      out.push({
        category: "deadline",
        label: "confirmed",
        statement: `Date given: ${when}`,
        start,
        end,
        reason: "A specific date is stated.",
      });
    } else if (explicit) {
      out.push({
        category: "deadline",
        label: "unclear",
        statement: `Date mentioned: ${when}`,
        start,
        end,
        reason: "A date is given, but it isn't clear what it is for.",
      });
    } else {
      out.push({
        category: "deadline",
        label: "unclear",
        statement: `Relative timing: ${r.text}`,
        start,
        end,
        reason: "Relative timing, not an exact date.",
      });
    }
  }
  return out;
}

const ASSET_RE = /photos|pics|images|pictures|logo|content|text|copy|videos|product (?:data|details|list)/gi;

function assets(match: string): string {
  const found = [...new Set((match.match(ASSET_RE) ?? []).map((a) => a.toLowerCase()))];
  if (!found.length) return "content";
  return found.length === 1 ? found[0] : `${found.slice(0, -1).join(", ")} and ${found[found.length - 1]}`;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** All deterministic findings for a request. */
export function runRules(text: string, now: Date = new Date()): RuleFinding[] {
  const stated = "Stated in the request.";
  const content = [
    ...findRegex(text, CONTENT_RE, "content", (m) => `Client provides the ${assets(m)}`, stated),
    ...findRegex(
      text,
      CONTENT_SOURCE_RE,
      "content",
      (m) => `Client provides the ${assets(m).replace("pics", "photos")} (from their ${m.match(/insta(?:gram)?|facebook|fb|google drive|drive|website|site|page|catalogue|catalog/i)?.[0] ?? "own channels"})`,
      stated,
    ),
    ...findRegex(text, CONTENT_FROM_RE, "content", (m) => `${capitalise(m.replace(/\s+will\s+(come|be provided|be sent|be shared|be supplied)\s+/i, " comes "))}`, stated),
  ];
  const insideContent = (f: RuleFinding) => content.some((c) => f.start < c.end && c.start < f.end);
  return [
    ...findKeywords(text, DELIVERABLES, "deliverable", stated).filter((f) => !insideContent(f)).slice(0, 2),
    ...findKeywords(text, FEATURES, "features", stated),
    ...findKeywords(text, PLATFORMS, "platforms", stated).slice(0, 1),
    ...content,
    ...findRegex(
      text,
      APPROVAL_RE,
      "responsibilities",
      (m) => `Approved by ${m.split(/\s+(?:will|shall|is going to)\s+/i)[0]}`,
      stated,
    ),
    ...findRegex(text, REVISIONS_RE, "done", (m) => `Revisions: ${m}`, stated),
    ...findRegex(text, HOSTING_RE, "technical", (m) => `Mentions: ${m}`, stated),
    ...findRegex(text, PAGE_COUNT_RE, "size", (m) => `Size: ${m}`, stated),
    ...findRegex(text, SECTIONS_RE, "size", (m) => m.replace(/^sections?:\s*/i, "Sections: "), stated),
    ...findRegex(
      text,
      BUDGET_RE,
      "budget",
      (m) =>
        /^(around|approx|approximately|about|roughly|~)/i.test(m)
          ? `Budget approx. ${m.replace(/^(around|approx\.?|approximately|about|roughly|~)\s*/i, "")}`
          : `Budget: ${m}`,
      "An amount is stated.",
    ),
    ...findRegex(
      text,
      BUDGET_WORD_RE,
      "budget",
      (m) => `Budget: ${m.replace(/^budget\s*(?:is|hai|of|:|=)?\s*/i, "")}`,
      "An amount is stated.",
    ),
    ...findDates(text, now),
  ];
}
