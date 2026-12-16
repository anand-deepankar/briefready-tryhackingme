/**
 * Numbers, amounts, durations and dates written in Hindi (Devanagari) or
 * Hinglish (Hindi in Latin letters): "dus hazaar", "डेढ़ लाख", "do mahine mein",
 * "15 जनवरी तक".
 */

const DEVANAGARI_DIGITS = "०१२३४५६७८९";

/** "१५" → "15". Other characters are left alone, so string length is unchanged. */
export function asciiDigits(s: string): string {
  return s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

/** Number words in Hinglish and Hindi, with the value they stand for. */
export const NUMBER_WORDS: Record<string, number> = {
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9,
  das: 10, dus: 10, gyarah: 11, barah: 12, baarah: 12, pandrah: 15, bees: 20, pachees: 25, pachchis: 25,
  tees: 30, chalis: 40, chaalis: 40, pachaas: 50, pachas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90,
  sau: 100, dedh: 1.5, dhai: 2.5, dhaai: 2.5,
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, ग्यारह: 11,
  बारह: 12, पंद्रह: 15, बीस: 20, पच्चीस: 25, तीस: 30, चालीस: 40, पचास: 50, साठ: 60, सत्तर: 70, अस्सी: 80,
  नब्बे: 90, सौ: 100, डेढ़: 1.5, डेढ: 1.5, ढाई: 2.5,
  // English, for durations
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12,
};

const WORDS = Object.keys(NUMBER_WORDS)
  .sort((a, b) => b.length - a.length)
  .join("|");

/** "15", "१५", "dus", "डेढ़" → a number, or null. */
export function numberFrom(token: string): number | null {
  const t = asciiDigits(token.trim().toLowerCase()).replace(/,/g, "");
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  return NUMBER_WORDS[t] ?? NUMBER_WORDS[token.trim()] ?? null;
}

const NUM = `(?:[0-9०-९][0-9०-९,]*(?:\\.[0-9०-९]+)?|${WORDS})`;
const B = (src: string) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${src})(?![\\p{L}\\p{M}\\p{N}])`, "giu");

// ---------------------------------------------------------------------------
// Amounts: "budget 15 hazaar", "pachaas hazaar tak", "डेढ़ लाख रुपये"
// ---------------------------------------------------------------------------

const AMOUNT_RE = B(
  `(?:(?:budget|बजट)\\s*(?:[:\\-]|hai|है|kareeb|करीब|lagbhag|लगभग)?\\s*)?(?:₹|rs\\.?|रु\\.?)?\\s*(${NUM})\\s*(hazaa?r|हज़ार|हजार|lakh|lac|लाख|k)(?:\\s*(?:rupaye|rupees|rupaiye|रुपये|रुपए))?(?:\\s*(tak|तक|ke (?:andar|beech)|के अंदर))?`,
);

export interface Found {
  start: number;
  end: number;
  text: string;
}

export interface AmountFound extends Found {
  rupees: number;
  upTo: boolean;
}

const MULTIPLIER: Record<string, number> = { hazar: 1e3, hazaar: 1e3, हज़ार: 1e3, हजार: 1e3, k: 1e3, lakh: 1e5, lac: 1e5, लाख: 1e5 };

export function findHindiAmounts(text: string): AmountFound[] {
  const out: AmountFound[] = [];
  for (const m of text.matchAll(AMOUNT_RE)) {
    const n = numberFrom(m[1]);
    const mult = MULTIPLIER[m[2].toLowerCase()] ?? MULTIPLIER[m[2]];
    if (n === null || !mult) continue;
    // Plain "15k" in English is handled by the English budget rules.
    if (m[2].toLowerCase() === "k" && !/[ऀ-ॿ]|budget|hai|tak/i.test(m[0])) continue;
    const start = m.index ?? 0;
    out.push({ start, end: start + m[0].length, text: m[0], rupees: Math.round(n * mult), upTo: Boolean(m[3]) });
  }
  return out;
}

export const formatRupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

// ---------------------------------------------------------------------------
// Durations: "in 8 weeks", "within 2 months", "do mahine mein", "दो महीने में"
// ---------------------------------------------------------------------------

const UNIT: Record<string, string> = {
  day: "day", days: "day", din: "day", dino: "day", dinon: "day", दिन: "day", दिनों: "day",
  week: "week", weeks: "week", hafte: "week", hafton: "week", हफ्ते: "week", हफ़्ते: "week", हफ्तों: "week", सप्ताह: "week",
  month: "month", months: "month", mahine: "month", mahino: "month", mahinon: "month", महीने: "month", महीनों: "month",
};
const UNITS = Object.keys(UNIT)
  .sort((a, b) => b.length - a.length)
  .join("|");

const DURATION_RE = B(
  `(?:(?:within|in)\\s+(${NUM})\\s+(${UNITS})|(${NUM})\\s+(${UNITS})\\s+(?:mein|me|mai|ke andar|के अंदर|में))`,
);

export interface DurationFound extends Found {
  amount: number;
  unit: "day" | "week" | "month";
}

export function findDurations(text: string): DurationFound[] {
  const out: DurationFound[] = [];
  for (const m of text.matchAll(DURATION_RE)) {
    const n = numberFrom(m[1] ?? m[3] ?? "");
    const unit = UNIT[(m[2] ?? m[4] ?? "").toLowerCase()] ?? UNIT[m[2] ?? m[4] ?? ""];
    if (n === null || !unit || n <= 0 || n > 36) continue;
    const start = m.index ?? 0;
    out.push({ start, end: start + m[0].length, text: m[0], amount: n, unit: unit as DurationFound["unit"] });
  }
  return out;
}

export const durationText = (d: DurationFound) => `${d.amount} ${d.unit}${d.amount === 1 ? "" : "s"}`;

// ---------------------------------------------------------------------------
// Dates written with Hindi month names: "15 जनवरी 2027 तक"
// ---------------------------------------------------------------------------

const MONTHS: Record<string, number> = {
  जनवरी: 0, फ़रवरी: 1, फरवरी: 1, मार्च: 2, अप्रैल: 3, अप्रेल: 3, मई: 4, जून: 5, जुलाई: 6, अगस्त: 7,
  सितंबर: 8, सितम्बर: 8, अक्टूबर: 9, अक्तूबर: 9, नवंबर: 10, नवम्बर: 10, दिसंबर: 11, दिसम्बर: 11,
};
const MONTH_NAMES_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const HINDI_DATE_RE = B(`([0-9०-९]{1,2})\\s*(${Object.keys(MONTHS).join("|")})(?:\\s*,?\\s*([0-9०-९]{4}))?`);
const HINDI_DEADLINE_CUE = /तक|से पहले|लाइव|लॉन्च|चाहिए|डेडलाइन|तैयार/;

export interface HindiDateFound extends Found {
  /** "15 January 2027" */
  english: string;
  deadline: boolean;
}

export function findHindiDates(text: string): HindiDateFound[] {
  const out: HindiDateFound[] = [];
  for (const m of text.matchAll(HINDI_DATE_RE)) {
    const day = Number(asciiDigits(m[1]));
    const month = MONTHS[m[2]];
    if (!day || day > 31 || month === undefined) continue;
    const start = m.index ?? 0;
    const end = start + m[0].length;
    const after = text.slice(end, end + 25);
    out.push({
      start,
      end,
      text: m[0],
      english: `${day} ${MONTH_NAMES_EN[month]}${m[3] ? ` ${asciiDigits(m[3])}` : ""}`,
      deadline: HINDI_DEADLINE_CUE.test(after),
    });
  }
  return out;
}
