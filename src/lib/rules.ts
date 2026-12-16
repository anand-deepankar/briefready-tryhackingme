import * as chrono from "chrono-node";
import { durationText, findDurations, findHindiAmounts, findHindiDates, formatRupees } from "./hindi";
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

// \p{M} matters for Hindi: Devanagari vowel signs are marks, and a word mustn't be cut before one.
function wordRe(source: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${source})(?![\\p{L}\\p{M}\\p{N}])`, "giu");
}

const DELIVERABLES: [string, string][] = [
  [
    "e-?commerce (?:web)?site|e-?commerce store|online (?:store|shop)|(?:shopify|woocommerce|woo-?commerce) (?:store|shop|site|website)",
    "Online store (e-commerce site)",
  ],
  ["menu card(?: design)?|menu design|मेनू कार्ड", "Menu card design"],
  ["landing page|लैंडिंग पेज", "Landing page"],
  ["ऑनलाइन (?:स्टोर|दुकान|शॉप)", "Online store (e-commerce site)"],
  ["web ?app(?:lication)?", "Web app"],
  ["(?:android and ios|ios and android|android|ios|iphone|mobile) apps?", "Mobile app"],
  ["website|web ?site|site|वेबसाइट|साइट", "Website"],
  ["apps?|ऐप|एप|ऐप्लिकेशन|एप्लीकेशन", "App"],
  ["logo|लोगो", "Logo"],
  ["dashboard", "Dashboard"],
  ["portal", "Portal"],
  ["chat ?bot", "Chatbot"],
  ["brochure", "Brochure"],
  ["mock-?ups?|ui design|ux design|ui/ux design", "UI design"],
];

const FEATURES: [string, string][] = [
  ["contact form|संपर्क फ़ॉर्म|संपर्क फॉर्म|कॉन्टैक्ट फॉर्म", "Contact form"],
  ["sign[- ]?up form|registration form|lead form|enquiry form|inquiry form|admission form", "Sign-up / enquiry form"],
  ["book(?:ing)? appointments?|appointment booking|bookings?|book a (?:table|slot|session)|बुकिंग", "Booking"],
  ["order(?:ing)? (?:\\w+ )?online|online order(?:ing|s)?|order kar(?: sake[nt]?| sakein| paye[nt]?| sake)?|ऑर्डर", "Online ordering"],
  ["(?:shopping )?cart", "Shopping cart"],
  ["reminders?|notifications?|रिमाइंडर", "Reminders / notifications"],
  ["blog|ब्लॉग", "Blog"],
  ["gallery|portfolio|गैलरी", "Gallery / portfolio"],
  ["(?:show|display) (?:our |the )?menu(?! card| design)|menu(?! card| design)|मेनू(?! कार्ड)", "Menu"],
  ["search", "Search"],
  ["google maps?|location map|map", "Map"],
  ["customer reviews|product reviews|ratings? (?:and|&) reviews?|reviews? (?:and|&) ratings?|reviews section|testimonials?", "Reviews / testimonials"],
  ["subscription (?:option|plans?|boxes?|model|orders?)|subscribe (?:and|&) save|recurring orders?", "Subscriptions"],
  ["wish ?lists?", "Wishlist"],
  ["order tracking|track (?:their |my |your )?orders?", "Order tracking"],
  ["coupons?|discount codes?|promo codes?", "Discount codes"],
  ["newsletter|email sign-?up", "Newsletter sign-up"],
  ["live chat|whatsapp (?:button|chat)", "Chat"],
  ["pricing (?:page|section|table)|prices? (?:dikhne|dikhe|dikhao|dikhaye)", "Prices shown"],
  ["faq", "FAQ"],
];

const PAYMENTS: [string, string][] = [
  ["cash on delivery|\\bcod\\b", "Cash on delivery"],
  ["upi", "UPI payments"],
  ["razorpay|paytm|phonepe|stripe|payu|cashfree|instamojo|paypal", "Payment gateway named"],
  ["(?:credit|debit) cards?|card payments?", "Card payments"],
  ["online payments?|payments? online|pay online|payment gateway|checkout|payments?|पेमेंट|भुगतान", "Online payments"],
];

const ACCOUNTS: [string, string][] = [
  ["log ?in|sign[- ]?up(?! form)|user accounts?|customer accounts?|members? area|register(?!ation form)|otp|लॉगिन|लॉग इन", "User accounts / login"],
];

const ADMIN: [string, string][] = [
  [
    "admin panel|admin dashboard|admin|cms|backend|एडमिन|(?:front desk|staff|owner|teachers?|our team|manager)(?:\\s+[\\p{L}]+){0,3}\\s+dashboard|dashboard (?:to|for) manag[\\p{L}]*",
    "Admin panel / CMS",
  ],
];

const SHIPPING_RE = wordRe(
  "home delivery|free delivery|free shipping|deliver(?:y|ies)? (?:across|all over|within|in|to) [^.,;\\n]{1,30}|ship (?:across|all over|anywhere in|within|to|pan[- ]india)[^.,;\\n]{0,40}|shipping(?: (?:across|all over|to|within) [^.,;\\n]{1,30})?|courier|shiprocket|delhivery|blue ?dart|dtdc|delivery (?:sirf |only |bas )?[\\p{L}]+ (?:mein|me|tak)(?: hogi| karenge| hai)?|ghar (?:pe|par|tak) delivery|होम डिलीवरी|घर (?:पर|तक) (?:डिलीवरी|मँगा|मंगा)[\\p{L}\\p{M}]*|[0-9०-९]+ ?(?:km|किमी|किलोमीटर) (?:तक |के अंदर )?डिलीवरी",
);
const OFFLINE_RE = wordRe(
  "(?:work|works|working|use|usable|available) offline|offline (?:mode|use|access|support)|without (?:the )?internet|no internet|bina internet(?: ke)?|internet ke bina|बिना इंटरनेट(?: के)?|इंटरनेट के बिना|ऑफ़लाइन|ऑफलाइन",
);
const RETURNS_RE = wordRe("return policy|returns?(?: and| &) refunds?|refunds?|exchanges?|cancellation policy|cancellations?|रिटर्न|रिफंड|रिफ़ंड");
const APP_STORE_RE = wordRe("(?:google )?play store(?: account)?|app store(?: account)?|google play(?: account)?");
const FORMAT_WORD = "png|svg|pdf|jpe?g|eps|vector(?: files?)?|print[- ]ready|source files?|high[- ]res(?:olution)?";
const FORMATS_RE = wordRe(`(?:${FORMAT_WORD})(?:\\s*(?:,|and|&|/|or)\\s*(?:${FORMAT_WORD}))*`);
const RIGHTS_RE = wordRe(
  "full (?:rights|ownership|copyright)|copyright|trademark(?:ed)?|ownership|commercial use|exclusive rights|usage rights|कॉपीराइट|कॉपी राइट|पूरा अधिकार|मालिकाना हक़?|ट्रेडमार्क",
);

const PLATFORMS: [string, string][] = [
  ["android and ios|ios and android|एंड्रॉइड और आईफोन", "Android and iOS"],
  ["android|एंड्रॉइड|एंड्रॉयड", "Android"],
  ["ios|iphone|आईफोन|आईफ़ोन", "iOS"],
  ["mobile and desktop|desktop and mobile", "Mobile and desktop"],
  ["desktop", "Desktop"],
  ["tablets?", "Tablet"],
  ["mobile (?:pe|par)|phone (?:pe|par)|मोबाइल पर|फ़ोन पर|फोन पर|works? (?:well )?on (?:mobile|phones?)", "Works on mobile"],
];

const CONTENT_RE = wordRe(
  "(?:we(?:'ll| will| shall)|i(?:'ll| will)|[\\p{L}]+ will|client will)\\s+(?:send|provide|share|give|supply|write)\\s+(?:you\\s+)?(?:the\\s+|our\\s+|all\\s+)?(?:product\\s+)?(?:photos|images|pictures|logo|content|text|copy|descriptions|product (?:data|details|list))(?:\\s+(?:and|&)\\s+(?:the\\s+)?(?:product\\s+)?(?:photos|images|pictures|logo|content|text|copy|descriptions))?(?:\\s+(?:myself|ourselves))?",
);

const CONTENT_SOURCE_RE = wordRe(
  "(?:my|our)\\s+(?:insta(?:gram)?|facebook|fb|google drive|drive|website|site|page|catalogue|catalog)\\s+has\\s+(?:the\\s+|our\\s+|some\\s+|all\\s+)?(?:pics|photos|images|pictures|content|videos|product photos)",
);

const CONTENT_FROM_RE = wordRe(
  "(?:copy|content|text|photos|images|pictures|logo|product data)\\s+will\\s+(?:come|be provided|be sent|be shared|be supplied)\\s+(?:from|by)\\s+[^.\\n]+",
);

const ASSET_WORDS = "photos?|pics?|images?|content|text|logo|menu|results|product(?:s)?(?: ki)? list|list|details|prices";
const CONTENT_HINGLISH_RE = wordRe(
  `(?:${ASSET_WORDS})(?:\\s+[\\p{L}\\p{N}]+){0,5}?\\s+(?:(?:de|bhej|send kar)\\s*)?(?:dunga|dungi|denge|dega|degi|bhejunga|bhejenge|bhej dunga|bhej denge)`,
);
const CONTENT_FROM_SOURCE_RE = wordRe(
  `(?:${ASSET_WORDS})\\s+(?:[\\p{L}]+\\s+){0,2}?(?:insta(?:gram)?|website|facebook|fb|drive|whatsapp)\\s+se\\s+le\\s*(?:lena|lo|lijiye|lijie)`,
);
const CONTENT_HINDI_RE = wordRe(
  "(?:फोटो|फ़ोटो|तस्वीरें|कंटेंट|टेक्स्ट|लोगो|मेनू|लिस्ट|जानकारी)(?:\\s+[\\p{L}\\p{M}\\p{N}]+){0,5}?\\s+(?:दूंगा|दूँगा|दूंगी|दूँगी|देंगे|भेज दूंगा|भेज दूँगा|भेज दूंगी|भेज दूँगी|भेज देंगे|भेजूंगा|भेजूँगा|भेजूंगी|भेजूँगी|भेजेंगे)",
);

const CONTENT_CUE = /\b(copy|content|text|photos?|images?|pictures?|logo|assets?)\b/i;

const APPROVAL_RE = wordRe(
  "[\\p{L}.]+(?:\\s[\\p{L}.]+)?\\s+(?:will|shall|is going to)\\s+(?:approve|review|sign off)(?:\\s+(?:the\\s+)?(?:designs?|work|site|app))?",
);

const REVISIONS_RE = wordRe("(?:\\w+|\\d+)\\s+rounds? of (?:revisions?|changes)(?:\\s+included)?");

const HOSTING_RE = wordRe(
  "(?:our |existing |own )?(?:domain(?: name)?|hosting|vercel|aws|godaddy|hostinger|wordpress|shopify)(?: account)?",
);

const SMALL_NUMBER_WORDS =
  "one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|chaar|paanch|panch|chhe|saat|aath|nau|das|dus|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस";
const PAGE_COUNT_RE = wordRe(
  `(?:[0-9०-९]+(?:\\s*-\\s*[0-9०-९]+)?|${SMALL_NUMBER_WORDS})[\\s-]*(?:pages?|screens?|sections?|products?|concepts?|पेज|पन्ने|स्क्रीन|प्रोडक्ट)`,
);

const SECTIONS_RE = wordRe("sections?:\\s*[^.\\n]+");

const PAGE_NAME = "home|about(?: us| me)?|services|contact(?: us)?|menu|gallery|blog|faq|pricing|portfolio|team|testimonials|products|shop|careers";
/** "home, services, about me and contact pages" or "pages: home, menu and contact". */
const PAGE_LIST_RE = wordRe(
  `(?:(?:${PAGE_NAME})(?:\\s*(?:,|and|&)\\s*(?:${PAGE_NAME})){2,}\\s+pages|pages?\\s*(?::|like|such as)\\s*(?:${PAGE_NAME})(?:\\s*(?:,|and|&)\\s*(?:${PAGE_NAME})){1,})`,
);

const COLOUR = "blue|red|green|black|white|gold(?:en)?|pink|purple|orange|yellow|gr[ae]y|navy|maroon|beige|cream|brown|teal";
const HINDI_COLOUR = "नीला|नीले|लाल|हरा|हरे|पीला|पीले|काला|काले|सफ़ेद|सफेद|सुनहरा|गुलाबी|नारंगी";
/** A colour scheme is a concrete style decision: "blue and white colours", "colours like our logo", "रंग नीला और सफ़ेद". */
const COLOURS_RE = wordRe(
  `(?:${COLOUR})(?:\\s*(?:,|and|&)\\s*(?:${COLOUR})){1,3}\\s+(?:colou?rs?|theme|palette|colou?r scheme)|(?:colou?rs?|colou?r scheme|palette)\\s+(?:should be\\s+|in\\s+|of\\s+)?(?:${COLOUR})(?:\\s*(?:,|and|&)\\s*(?:${COLOUR})){1,3}|(?:colou?rs?|palette)\\s+(?:[\\p{L}]+\\s+){0,3}?(?:logo|brand)(?:\\s+(?:wale|wali|jaise|jaisa|ke|like))?|(?:logo|brand) colou?rs|रंग\\s+(?:${HINDI_COLOUR})(?:\\s*(?:और|,)\\s*(?:${HINDI_COLOUR}))*`,
);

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

const DEADLINE_CUE = /\b(by|before|on|launch|live|deadline|deliver|ready|due|until|go[- ]live|release|tak|pehle|chahiye)\b/i;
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
    ...findRegex(text, CONTENT_HINGLISH_RE, "content", (m) => `Client provides the ${assets(m)}`, stated),
    ...findRegex(
      text,
      CONTENT_FROM_SOURCE_RE,
      "content",
      (m) => `Client provides the ${assets(m).replace("pics", "photos")} (take from their ${m.match(/insta(?:gram)?|website|facebook|fb|drive|whatsapp/i)?.[0] ?? "own channels"})`,
      stated,
    ),
    ...findRegex(text, CONTENT_HINDI_RE, "content", () => "Client provides the content", stated),
  ];
  const insideContent = (f: RuleFinding) => content.some((c) => f.start < c.end && c.start < f.end);

  const durations: RuleFinding[] = findDurations(text).map((d) => ({
    category: "deadline",
    label: "confirmed",
    statement: `Ready within ${durationText(d)}`,
    start: d.start,
    end: d.end,
    reason: "A fixed duration is stated. Agree the start date.",
  }));
  const hindiDates: RuleFinding[] = findHindiDates(text).map((d) =>
    d.deadline
      ? { category: "deadline", label: "confirmed", statement: `Date given: ${d.english}`, start: d.start, end: d.end, reason: "A specific date is stated." }
      : {
          category: "deadline",
          label: "unclear",
          statement: `Date mentioned: ${d.english}`,
          start: d.start,
          end: d.end,
          reason: "A date is given, but it isn't clear what it is for.",
        },
  );
  const hindiAmounts: RuleFinding[] = findHindiAmounts(text).map((a) => ({
    category: "budget",
    label: "confirmed",
    statement: `Budget: ${a.upTo ? "up to " : ""}${formatRupees(a.rupees)}`,
    start: a.start,
    end: a.end,
    reason: "An amount is stated.",
  }));

  return [
    ...findKeywords(text, DELIVERABLES, "deliverable", stated).filter((f) => !insideContent(f)).slice(0, 2),
    ...findKeywords(text, FEATURES, "features", stated).filter((f) => !insideContent(f)),
    ...findKeywords(text, PAYMENTS, "payments", stated).map((f) =>
      f.statement === "Payment gateway named" ? { ...f, statement: `Payments through ${text.slice(f.start, f.end)}` } : f,
    ),
    ...findKeywords(text, ACCOUNTS, "accounts", stated),
    ...findKeywords(text, ADMIN, "admin", stated),
    ...findRegex(text, SHIPPING_RE, "shipping", (m) => `Delivery: ${m}`, stated),
    ...findRegex(text, RETURNS_RE, "returns", (m) => `Mentions ${m.toLowerCase()}`, stated),
    ...findRegex(text, APP_STORE_RE, "app_store", (m) => `Publishing: ${m}`, stated),
    ...findRegex(text, FORMATS_RE, "formats", (m) => `Files: ${m.toUpperCase().replace(/ AND /g, " and ").replace(/ OR /g, " or ")}`, stated),
    ...findRegex(text, RIGHTS_RE, "usage_rights", (m) => `Rights: ${m}`, stated),
    ...findKeywords(text, PLATFORMS, "platforms", stated).slice(0, 1),
    ...findRegex(text, OFFLINE_RE, "platforms", () => "Works offline", stated),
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
    ...findRegex(text, PAGE_LIST_RE, "size", (m) => `Pages: ${m.replace(/^pages?\s*(?::|like|such as)\s*/i, "").replace(/\s+pages$/i, "")}`, stated),
    ...findRegex(text, COLOURS_RE, "style", (m) => `Colours: ${m}`, stated),
    ...hindiAmounts,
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
    // Durations and Hindi dates come before English date parsing, which would read "in 8 weeks" as a vague date.
    ...durations,
    ...hindiDates,
    ...findDates(text, now),
  ];
}
