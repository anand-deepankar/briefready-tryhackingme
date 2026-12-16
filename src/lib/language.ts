import type { Lang } from "./types";

/**
 * Which language the client wrote in: Hindi (Devanagari script), Hinglish
 * (Hindi in Latin letters, often mixed with English) or English.
 */

const DEVANAGARI = /[ऀ-ॿ]/g;
const LATIN = /[A-Za-z]/g;

// Common Hindi words written in Latin letters. Two or more distinct ones mark a request as Hinglish.
const HINGLISH_WORDS = [
  "hai", "hain", "chahiye", "chaiye", "mujhe", "humein", "hume", "mera", "meri", "mere", "hamara", "hamari", "hamare",
  "apna", "apni", "apne", "aap", "aapko", "ke liye", "kar do", "kardo", "bana do", "banado", "banana", "karna", "karni",
  "dena", "de do", "dedo", "lena", "le lena", "aur", "bhi", "nahi", "nahin", "kya", "kitna", "kitne", "jaldi", "thoda",
  "sa", "si", "wala", "wali", "dunga", "denge", "bhej", "tak", "se pehle", "mahine", "hafte", "hazaar", "hazar",
  "lagega", "bata", "batao", "achha", "accha", "badhiya", "sasta", "bhai", "ji", "ho jaye", "hona", "honi",
];
const HINGLISH_RE = new RegExp(`(?<![\\p{L}])(?:${HINGLISH_WORDS.map((w) => w.replace(/ /g, "\\s+")).join("|")})(?![\\p{L}])`, "giu");

export function detectLanguage(text: string): Lang {
  const deva = (text.match(DEVANAGARI) ?? []).length;
  const latin = (text.match(LATIN) ?? []).length;
  if (deva > 0 && deva >= latin * 0.5) return "hi";
  const found = new Set((text.match(HINGLISH_RE) ?? []).map((w) => w.toLowerCase().replace(/\s+/g, " ")));
  // "sa", "si", "ji" and "bhi" are too short to count alone.
  const strong = [...found].filter((w) => !["sa", "si", "ji", "bhi", "aur", "tak"].includes(w));
  if (strong.length >= 2 || (strong.length >= 1 && found.size >= 3)) return "hinglish";
  return "en";
}
