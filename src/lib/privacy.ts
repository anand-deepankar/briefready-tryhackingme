// ---------------------------------------------------------------------------
// Personal-detail masking. Runs before anything reaches the AI provider, the
// shared history or browser storage. Order matters: the more specific
// patterns run first, so a card number isn't half-eaten by the phone rule.
// Labelled details (passwords, account numbers, addresses, names) are only
// masked when the text labels them, so ordinary project wording is left alone.
// ---------------------------------------------------------------------------

type Mask = (match: string, groups: string[]) => string | null;

// Passwords and keys people paste for hosting or domain logins: "password: Hunter@123".
const SECRET_RE =
  /\b(password|passwd|pwd|passcode|api[ -]?key|secret[ -]?key|access[ -]?key)(\s*(?:[:=]|\bis\b)\s*)("[^"]{1,80}"|'[^']{1,80}'|[^\s,;]{1,80})/gi;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// UPI IDs look like name@bank, with no dot after the @.
const UPI_RE =
  /\b[\w.-]{2,64}@(?:okaxis|oksbi|okhdfcbank|okicici|ybl|ibl|axl|paytm|apl|upi|yapl|fbl|pthdfc|ptsbi|ptyes|ptaxis|waicici|wahdfcbank|icici|sbi|hdfcbank|axisbank|kotak|freecharge|airtel|jupiteraxis|slc|naviaxis)\b(?!\.)/gi;
const GSTIN_RE = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/gi;
const PAN_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const CARD_RE = /\b(?:\d{4}([ -]?)\d{4}\1\d{4}\1\d{4}|\d{4}([ -]?)\d{6}\2\d{5})\b/g;
const AADHAAR_RE = /\b\d{4}[ -]\d{4}[ -]\d{4}\b|(?<=\b(?:aadhaar|aadhar|uid)\s*(?:no\.?|number)?\s*[:\-]?\s*)\d{12}\b/gi;
const ACCOUNT_RE = /\b(a\/c|acct|account)(\s*(?:no\.?|number|#)?\s*[:\-]?\s*)(\d[\d -]{7,22}\d)\b/gi;
const IFSC_RE = /\b[A-Z]{4}0[A-Z0-9]{6}\b/g;
const PHONE_RE = /(?<![\w])(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,5}(?![\w])/g;
// Names given with an explicit label: "My name is Priya Sharma", "Contact person: Ravi", "mera naam Rohit".
// "Business name:", "shop name:" and the like are kept, because the brief needs them.
const NAME_RE =
  /\b([Mm]y name is|[Mm]y name['’]s|(?<!(?:[Bb]usiness|[Ss]hop|[Bb]rand|[Cc]ompany|[Dd]omain|[Ss]ite|[Ww]ebsite|[Aa]pp|[Pp]roject|[Ff]ile|[Ss]tore|[Pp]age|[Pp]roduct|[Uu]ser)\s)[Nn]ame\s*:|[Cc]ontact (?:person|name)\s*:?|[Mm]era naa?m|I am|I['’]m)(\s+)([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/g;
const NOT_NAMES = new Set(
  "Looking Planning Interested Hoping Trying Writing Reaching From The A An Not Just So Very Here Back Urgent Important Needed Ready Available Okay Ok Fine Good Great Sure Excited Happy Glad Sorry Done Busy Free New Open Also Currently Still Going Starting Building Opening Launching".split(
    " ",
  ),
);
// Sign-offs: "Regards,\nNeha Kapoor" or "Thanks, Neha" at the end of a line.
const SIGNOFF_RE =
  /\b((?:[Bb]est |[Ww]arm |[Kk]ind )?[Rr]egards|[Tt]hanks|[Tt]hank you|[Cc]heers|[Ss]incerely|[Bb]est)(,?[ \t]*\n[ \t]*|,[ \t]+)([A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){0,2})(?=[ \t]*(?:\n|$|[|,]))/g;
// Only addresses someone labels as such ("Address: …", "our address is …"), and only if they contain a number.
const ADDRESS_RE = /\b((?:shop |office |home |postal |delivery |billing |our |my )?address)(\s*(?:[:\-–]|\bis\b)\s*)([^\n]{4,160})/gi;
const ADDRESS_ABBR = /(?:^|[\s,(])(?:no|rd|st|opp|nr|near|ave|apt|bldg|flat|sec|ph|dist|po|ps|[a-z])$/i;

/** Where a labelled address ends: after its PIN code, or at the end of its sentence. */
function addressEnd(rest: string): number {
  const pin = /\b\d{3}\s?\d{3}\b/.exec(rest);
  if (pin) return pin.index + pin[0].length;
  for (const m of rest.matchAll(/[.!?;](?=\s|$)/g)) {
    if (m[0] === ";" || !ADDRESS_ABBR.test(rest.slice(0, m.index))) return m.index;
  }
  return rest.length;
}

const looksSecret = (v: string) => /[\d\W_]/.test(v.replace(/^["']|["']$/g, ""));

const RULES: Array<[RegExp, Mask]> = [
  [SECRET_RE, (_m, [label, sep, value]) => (looksSecret(value) ? `${label}${sep}[password hidden]` : null)],
  [EMAIL_RE, () => "[email hidden]"],
  [UPI_RE, () => "[UPI ID hidden]"],
  [GSTIN_RE, () => "[GST number hidden]"],
  [PAN_RE, () => "[PAN hidden]"],
  [CARD_RE, () => "[card number hidden]"],
  [AADHAAR_RE, () => "[ID number hidden]"],
  [ACCOUNT_RE, (_m, [label, sep]) => `${label}${sep}[account number hidden]`],
  [IFSC_RE, () => "[IFSC hidden]"],
  [
    PHONE_RE,
    (m) => {
      const digits = m.replace(/\D/g, "");
      return digits.length < 10 || digits.length > 13 ? null : "[phone hidden]";
    },
  ],
  [NAME_RE, (_m, [label, gap, name]) => (NOT_NAMES.has(name.split(/\s+/)[0]) ? null : `${label}${gap}[name hidden]`)],
  [SIGNOFF_RE, (_m, [label, gap, name]) => (NOT_NAMES.has(name.split(/\s+/)[0]) ? null : `${label}${gap}[name hidden]`)],
  [
    ADDRESS_RE,
    (m, [label, sep, rest]) => {
      const end = addressEnd(rest);
      const address = rest.slice(0, end);
      if (!/\d/.test(address) || address.includes("hidden]")) return null;
      return `${label}${sep}[address hidden]${rest.slice(end)}`;
    },
  ],
];

export function maskContacts(text: string): { text: string; count: number } {
  let count = 0;
  let out = text;
  for (const [re, mask] of RULES) {
    out = out.replace(re, (match: string, ...args: unknown[]) => {
      const at = args.findIndex((a) => typeof a === "number");
      const groups = args.slice(0, at).map((g) => (typeof g === "string" ? g : ""));
      const masked = mask(match, groups);
      if (masked === null) return match;
      count++;
      return masked;
    });
  }
  return { text: out, count };
}
