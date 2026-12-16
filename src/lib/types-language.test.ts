import { describe, expect, it } from "vitest";
import { analyseRequest } from "./analyse";
import { composeBrief, composeQuestions, questionsAsChat } from "./compose";
import { detectProjectType, PROJECT_MAPS, typeFromText } from "./decisions";
import { findDurations, findHindiAmounts, findHindiDates } from "./hindi";
import { detectLanguage } from "./language";
import { newSession, withProjectType, deriveQuestions } from "./session";
import { dropMisfiled, locateQuote } from "./verify";
import { findVagueTerms } from "./vague";

const NOW = new Date("2026-12-17T10:00:00+05:30");
const rules = (text: string) => analyseRequest(text, { now: NOW });
const missing = (items: { label: string; category: string }[]) => items.filter((i) => i.label === "missing").map((i) => i.category);

describe("decision maps per project type", () => {
  it.each([
    ["Need a Shopify store for my candles", "store"],
    ["We want an Android app for our gym", "app"],
    ["Logo for my tea brand", "design"],
    ["Website for my bakery", "website"],
    ["Landing page for our webinar", "website"],
    ["मुझे अपनी दुकान के लिए एक ऑनलाइन स्टोर चाहिए", "store"],
    ["हमें एक ऐप चाहिए", "app"],
  ])("detects %s as %s", (text, type) => {
    expect(typeFromText(text)).toBe(type);
  });

  it("a store request is checked for payments, delivery and returns", async () => {
    const r = await rules("We want an online store for handmade candles with about 40 products.");
    expect(r.projectType).toBe("store");
    expect(missing(r.items)).toEqual(expect.arrayContaining(["payments", "shipping", "returns"]));
    expect(missing(r.items)).not.toContain("platforms");
  });

  it("an app request is checked for platforms, logins, admin and app store publishing", async () => {
    const r = await rules("We need an app for our gym members to book classes.");
    expect(r.projectType).toBe("app");
    expect(r.items.find((i) => i.category === "platforms")!.question).toMatch(/without internet/);
    expect(missing(r.items)).toEqual(expect.arrayContaining(["platforms", "accounts", "admin", "app_store"]));
  });

  it("a design request skips website questions and asks about formats and rights", async () => {
    const r = await rules("Need a logo for my tea brand Chai Kona. Budget ₹8,000.");
    expect(r.projectType).toBe("design");
    const m = missing(r.items);
    expect(m).toEqual(expect.arrayContaining(["formats", "usage_rights"]));
    expect(m).not.toContain("features");
    expect(m).not.toContain("platforms");
    expect(m).not.toContain("technical");
  });

  it("finds store and design specifics in the text", async () => {
    const store = await rules("Shopify store. Customers pay by UPI or cash on delivery, with home delivery within 5 km and a 7-day return policy.");
    const cats = (r: Awaited<ReturnType<typeof rules>>) => r.items.filter((i) => i.label === "confirmed").map((i) => i.category);
    expect(cats(store)).toEqual(expect.arrayContaining(["payments", "shipping", "returns"]));
    const logo = await rules("Logo design. Final files in PNG and SVG, and we want full ownership.");
    expect(cats(logo)).toEqual(expect.arrayContaining(["formats", "usage_rights"]));
  });

  it("switching type re-checks Missing points and keeps everything else", async () => {
    const r = await rules("Need a website for my bakery with online ordering. Budget ₹30,000.");
    const s = newSession(r);
    const confirmedBefore = s.items.filter((i) => i.label === "confirmed").map((i) => i.id);
    const asStore = withProjectType(s, "store");
    expect(asStore.projectType).toBe("store");
    expect(missing(asStore.items)).toEqual(expect.arrayContaining(["payments", "shipping", "returns"]));
    expect(asStore.items.filter((i) => i.label === "confirmed").map((i) => i.id)).toEqual(confirmedBefore);
    const back = withProjectType(asStore, "website");
    expect(missing(back.items)).not.toContain("payments");
    expect(new Set(missing(back.items))).toEqual(new Set(missing(s.items)));
  });

  it("a Missing point the user edited survives a type switch", async () => {
    const s = newSession(await rules("Website for my bakery."));
    const platforms = s.items.find((i) => i.category === "platforms")!;
    const edited = { ...s, items: s.items.map((i) => (i.id === platforms.id ? { ...i, edited: true, statement: "Ask on call" } : i)) };
    const asDesign = withProjectType(edited, "design");
    expect(asDesign.items.some((i) => i.id === platforms.id)).toBe(true);
  });

  it("brief, questions and labels follow the type's wording", async () => {
    const s = withProjectType(newSession(await rules("Online store for candles.")), "store");
    const brief = composeBrief(s.items, "store");
    expect(brief.map((f) => f.label)).toEqual(expect.arrayContaining(["Products and categories", "Payments", "Delivery and shipping"]));
    const qs = composeQuestions(s.items, "store", "en").map((q) => q.text);
    expect(qs.some((q) => /payment methods/i.test(q))).toBe(true);
  });

  it("detects the type from a confirmed deliverable first", () => {
    expect(
      detectProjectType([
        { category: "deliverable", label: "unclear", statement: "Some kind of website", quote: "site" },
        { category: "deliverable", label: "confirmed", statement: "Android app", quote: "Android app" },
      ]).type,
    ).toBe("app");
  });

  it("every type's required decisions are distinct and include the deliverable, deadline and budget", () => {
    for (const map of Object.values(PROJECT_MAPS)) {
      expect(new Set(map.required).size).toBe(map.required.length);
      expect(map.required).toEqual(expect.arrayContaining(["deliverable", "deadline", "budget"]));
    }
  });
});

describe("Hindi and Hinglish", () => {
  it.each([
    ["Need a modern website quickly.", "en"],
    ["Mujhe apne restaurant ke liye ek website chahiye. Jaldi chahiye.", "hinglish"],
    ["Bhai mere salon ka Instagram hai, usse dekh ke ek website bana do.", "hinglish"],
    ["मुझे अपने रेस्टोरेंट के लिए एक वेबसाइट चाहिए।", "hi"],
    ["We are a bakery in Pune and need a site.", "en"],
  ])("detects the language of %s", (text, lang) => {
    expect(detectLanguage(text)).toBe(lang);
  });

  it.each([
    ["budget 15 hazaar hai", 15000, false],
    ["pachaas hazaar tak", 50000, true],
    ["dus hazaar rupaye", 10000, false],
    ["बजट 20 हज़ार", 20000, false],
    ["डेढ़ लाख रुपये तक", 150000, true],
    ["बजट १५ हजार", 15000, false],
  ])("reads the amount in %s", (text, rupees, upTo) => {
    const [a] = findHindiAmounts(text);
    expect(a?.rupees).toBe(rupees);
    expect(a?.upTo).toBe(upTo);
  });

  it.each([
    ["Do mahine mein ready ho jaye", 2, "month"],
    ["We'd like a beta in 8 weeks", 8, "week"],
    ["दो महीने में तैयार", 2, "month"],
    ["10 din ke andar", 10, "day"],
  ])("reads the duration in %s", (text, amount, unit) => {
    const [d] = findDurations(text);
    expect(d?.amount).toBe(amount);
    expect(d?.unit).toBe(unit);
  });

  it("reads dates with Hindi month names", () => {
    const [d] = findHindiDates("वेबसाइट 15 जनवरी 2027 तक चाहिए");
    expect(d.english).toBe("15 January 2027");
    expect(d.deadline).toBe(true);
  });

  it.each(["जल्दी चाहिए", "सस्ता सा", "डिज़ाइन सिंपल रखना", "अगले हफ्ते तक", "turant chahiye", "kam budget hai", "दिवाली से पहले"])(
    "flags the vague phrase in %s",
    (text) => {
      expect(findVagueTerms(text).length).toBeGreaterThan(0);
    },
  );

  it("doesn't cut a Hindi word before its vowel sign", () => {
    expect(findVagueTerms("अच्छाई").length).toBe(0);
  });

  it("finds quotes across nukta and spelling variants", () => {
    const text = "हमें अगले हफ़्ते तक चाहिए।";
    expect(locateQuote(text, "अगले हफ्ते तक")).not.toBeNull();
    expect(locateQuote(text, "चाहिए।")).not.toBeNull();
  });

  it("a Hinglish request is understood without the AI", async () => {
    const r = await rules(
      "Hamari kirana dukaan ke liye app chahiye jisme customers order kar sakein aur UPI se pay karein. Android pe chahiye. Budget 50 hazaar tak. Do mahine mein ready ho jaye. Products ki list hum Excel mein denge.",
    );
    const c = (cat: string) => r.items.some((i) => i.category === cat && i.label === "confirmed");
    expect(r.language).toBe("hinglish");
    expect(r.projectType).toBe("app");
    for (const cat of ["deliverable", "features", "payments", "platforms", "budget", "deadline", "content"]) expect(c(cat)).toBe(true);
    expect(r.items.find((i) => i.category === "budget" && i.label === "confirmed")!.statement).toBe("Budget: up to ₹50,000");
  });

  it("a Hindi request is understood without the AI", async () => {
    const r = await rules("मुझे अपने रेस्टोरेंट के लिए एक वेबसाइट चाहिए। मेनू और बुकिंग होनी चाहिए। बजट 20 हज़ार है। जल्दी चाहिए। फोटो मैं भेज दूंगा।");
    const c = (cat: string) => r.items.some((i) => i.category === cat && i.label === "confirmed");
    expect(r.language).toBe("hi");
    for (const cat of ["deliverable", "features", "budget", "content"]) expect(c(cat)).toBe(true);
    expect(r.items.some((i) => i.category === "deadline" && i.label === "unclear")).toBe(true);
    for (const it of r.items) if (it.span) expect(r.request.slice(it.span[0], it.span[1])).toBe(it.quote);
  });

  it("questions come in the client's language, with English alongside", async () => {
    const s = newSession(await rules("Mujhe apne restaurant ke liye ek website chahiye. Design thoda premium lagna chahiye. Jaldi chahiye."));
    const rows = deriveQuestions(s);
    const deadline = rows.find((q) => q.category === "deadline")!;
    expect(deadline.text).toMatch(/^Aapne “Jaldi” likha hai\./);
    expect(deadline.english).toMatch(/^You mentioned “Jaldi”\./);
    const hindi = deriveQuestions({ ...s, questionLang: "hi" });
    expect(hindi.find((q) => q.category === "budget")!.text).toMatch(/बजट/);
    expect(deriveQuestions({ ...s, questionLang: "en" })[0].english).toBeNull();
    expect(questionsAsChat(["Q1"], "hinglish")).toMatch(/^Thanks! Quote bhejne se pehle/);
  });
});

describe("misfiled quotes", () => {
  it("keeps a reused phrase only where it belongs", () => {
    const kept = dropMisfiled([
      { category: "deadline", quote: "We need it by Friday" },
      { category: "content", quote: "We need it by Friday" },
      { category: "after_launch", quote: "We need it by Friday" },
      { category: "size", quote: "simple one-page site" },
      { category: "platforms", quote: "simple one-page site" },
      { category: "features", quote: "2 rounds of revisions" },
      { category: "done", quote: "2 rounds of revisions" },
      { category: "budget", quote: "Budget ₹8,000" },
    ] as const);
    expect(kept.map((k) => `${k.category}:${k.quote}`)).toEqual([
      "deadline:We need it by Friday",
      "size:simple one-page site",
      "done:2 rounds of revisions",
      "budget:Budget ₹8,000",
    ]);
  });
});

describe("rules added after the Round 3 held-out evaluation", () => {
  const confirmed = async (text: string) =>
    (await rules(text)).items.filter((i) => i.label === "confirmed").map((i) => `${i.category}:${i.statement}`);
  it.each([
    ["We ship across India through Shiprocket.", "shipping"],
    ["Delivery sirf Surat mein hogi abhi.", "shipping"],
    ["लोग ऑर्डर करके घर पर डिलीवरी मँगा सकें।", "shipping"],
    ["I'll write the text myself.", "content"],
    ["We'll provide product photos and descriptions.", "content"],
    ["फ़ोटो मैं भेज दूँगी।", "content"],
    ["A website with home, services, about me and contact pages.", "size"],
    ["Colours humare logo wale hi rakhne hain.", "style"],
    ["रंग नीला और सफ़ेद हो।", "style"],
    ["We want blue and white colours.", "style"],
    ["लोगो का पूरा कॉपीराइट हमारा होगा।", "usage_rights"],
    ["Our front desk needs a dashboard to manage classes.", "admin"],
    ["Mobile pe achhi dikhni chahiye.", "platforms"],
    ["The app should work offline at the farm.", "platforms"],
    ["Attendance bina internet ke bhi lag jaye.", "platforms"],
  ])("%s → %s", async (text, category) => {
    expect((await confirmed(text)).some((c) => c.startsWith(`${category}:`))).toBe(true);
  });
  it("black and white photos are not a colour scheme", async () => {
    expect((await confirmed("We have black and white photos of the shop.")).some((c) => c.startsWith("style:"))).toBe(false);
  });
  it("a mobile app is not 'works on mobile'", async () => {
    expect((await confirmed("We need a mobile app.")).some((c) => c === "platforms:Works on mobile")).toBe(false);
  });
  it.each(["calm", "warm and cozy", "इस महीने के आख़िर तक"])("flags %s as vague", (t) => {
    expect(findVagueTerms(t).length).toBeGreaterThan(0);
  });
});
