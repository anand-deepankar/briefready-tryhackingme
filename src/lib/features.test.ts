import { describe, expect, it } from "vitest";
import { analyseRequest } from "./analyse";
import { deliveryDate, googleCalendarUrl, icsFile } from "./calendar";
import { appendChanges, diffBrief, type BriefChange } from "./changes";
import { chatText, importText, parseEmail, parseWhatsApp } from "./importFile";
import { nudgeText } from "./nudge";
import { budgetCheck, draftQuote, inr, linesFromScope, notIncluded, quoteAsText, totals } from "./quote";
import { classifyAnswer, makeReply } from "./reply";
import { asProposal, checkScope, scopeReply, similar } from "./scope";
import { acceptProposals, newSession, withProjectType, withReply } from "./session";

const NOW = new Date("2026-12-17T10:00:00+05:30");
const review = async (text: string) => newSession(await analyseRequest(text, { now: NOW }));
const BAKERY = "Need a website for my bakery. 5 pages: home, menu, about, gallery, contact. Customers can order cakes online and pay by UPI. Budget ₹30,000. Launch by 10 January 2027.";

describe("quote builder", () => {
  it("drafts lines from confirmed scope only, with no prices", async () => {
    const s = await review(BAKERY);
    const q = draftQuote(s.items, "website");
    const texts = q.lines.map((l) => l.text);
    expect(texts[0]).toMatch(/website/i);
    expect(texts[0]).toMatch(/5 pages/);
    expect(texts.some((t) => /online ordering/i.test(t))).toBe(true);
    expect(q.lines.every((l) => l.rate === null)).toBe(true);
    expect(texts.some((t) => /budget|10 January/i.test(t))).toBe(false);
  });

  it("adds only new confirmed points on refresh", async () => {
    const s = await review(BAKERY);
    const q = draftQuote(s.items, "website");
    expect(linesFromScope(s.items, "website", q.lines)).toHaveLength(0);
    const r = makeReply("link", "x");
    const p = classifyAnswer("after_launch", "Monthly maintenance for 3 months", "website", r.id)!;
    const s2 = acceptProposals(withReply(s, r, [p]).session, [p.key]);
    const extra = linesFromScope(s2.items, "website", q.lines);
    expect(extra).toHaveLength(1);
    expect(extra[0].text).toMatch(/maintenance/i);
  });

  it("totals, GST and the budget check", () => {
    const q = {
      lines: [
        { id: "a", text: "Website", qty: 1, rate: 20000, from: null },
        { id: "b", text: "Extra page", qty: 2, rate: 2500, from: null },
        { id: "c", text: "Logo", qty: 1, rate: null, from: null },
      ],
      gst: true,
      notes: "",
    };
    expect(totals(q)).toEqual({ subtotal: 25000, gst: 4500, total: 29500, unpriced: 1 });
    const items = [{ category: "budget", label: "confirmed", statement: "Budget: ₹25,000" }] as never;
    expect(budgetCheck(items, 29500)).toMatchObject({ state: "over", difference: 4500 });
    expect(budgetCheck(items, 20000)).toMatchObject({ state: "within", difference: 5000 });
    expect(budgetCheck([{ category: "budget", label: "confirmed", statement: "Budget: 12-15 hazaar" }] as never, 16000)).toMatchObject({ state: "over", budget: 15000 });
    expect(budgetCheck([{ category: "budget", label: "confirmed", statement: "Budget: up to ₹1.5 lakh" }] as never, 1)).toMatchObject({ budget: 150000 });
    expect(inr(29500)).toBe("₹29,500");
  });

  it("lists open decisions as not included, and copies as text", async () => {
    const s = await review("Need a website for my bakery. Budget ₹30,000.");
    const excluded = notIncluded(s.items, "website");
    expect(excluded).toEqual(expect.arrayContaining(["Pages", "Deadline and milestones"]));
    expect(excluded).not.toContain("Budget");
    const q = draftQuote(s.items, "website");
    q.lines[0].rate = 25000;
    const text = quoteAsText(q, "Bakery website", s.items, "website");
    expect(text).toMatch(/Total: ₹25,000/);
    expect(text).toMatch(/Not included until agreed: .*Pages/);
  });
});

describe("brief history", () => {
  it("records a change from a client reply, with before and after", async () => {
    const s = await review("Need a modern website for my bakery quickly. Budget ₹15,000.");
    const r = makeReply("link", "x");
    const p = classifyAnswer("deadline", "15 January 2027", "website", r.id)!;
    const s2 = acceptProposals(withReply(s, r, [p]).session, [p.key]);
    const changes = diffBrief({ items: s.items, type: "website" }, { items: s2.items, type: "website" }, 1);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ category: "deadline", via: "reply", from: expect.stringMatching(/To be confirmed/), to: expect.stringMatching(/15 January 2027/) });
  });

  it("records a project type switch as one change", async () => {
    const s = await review("Need a website for candles.");
    const s2 = withProjectType(s, "store");
    const c = diffBrief({ items: s.items, type: "website" }, { items: s2.items, type: "store" }, 1);
    expect(c).toEqual([expect.objectContaining({ category: null, from: "Website", to: "Online store", via: "type" })]);
  });

  it("folds quick edits to the same line, and drops an edit that was undone", () => {
    const a: BriefChange = { at: 0, category: "budget", label: "Budget", from: "A", to: "B", via: "you" };
    const b: BriefChange = { ...a, at: 1000, from: "B", to: "C" };
    expect(appendChanges([a], [b])).toEqual([{ ...b, from: "A" }]);
    expect(appendChanges([a], [{ ...a, at: 2000, from: "B", to: "A" }])).toEqual([]);
    expect(appendChanges([a], [{ ...b, at: 10 * 60 * 1000 }])).toHaveLength(2);
  });

  it("no change, no entry", async () => {
    const s = await review(BAKERY);
    expect(diffBrief({ items: s.items, type: "website" }, { items: s.items, type: "website" })).toEqual([]);
  });
});

describe("scope-change checker", () => {
  const found = async (text: string) => (await analyseRequest(text, { now: NOW })).items;

  it("sorts a later message into new asks, changes, agreed and unclear", async () => {
    const s = await review(BAKERY);
    const msg = "Also add a blog. Budget can go to ₹35,000. Customers order cakes online. Make it look premium.";
    const f = checkScope(s.items, await found(msg), "website", "m1");
    const kind = (cat: string) => f.filter((x) => x.category === cat).map((x) => x.kind);
    expect(kind("features")).toEqual(expect.arrayContaining(["new", "agreed"]));
    expect(kind("budget")).toEqual(["change"]);
    expect(f.find((x) => x.category === "budget")!.was).toMatch(/30,000/);
    expect(kind("style")).toEqual(["unclear"]);
    expect(f[0].kind).toBe("change");
  });

  it("an answer to an open decision isn't scope creep", async () => {
    const s = await review("Need a website for my bakery. Budget ₹30,000.");
    const f = checkScope(s.items, await found("We need it live by 20 January 2027."), "website", "m2");
    expect(f.find((x) => x.category === "deadline")!.kind).toBe("open");
  });

  it("writes a reply in the client's language", async () => {
    const s = await review(BAKERY);
    const f = checkScope(s.items, await found("Also add a blog. Budget can go to ₹35,000."), "website", "m3");
    expect(scopeReply(f, "en")).toMatch(/wasn’t in the brief we agreed[\s\S]*budget/);
    expect(scopeReply(f, "hinglish")).toMatch(/final brief mein nahi tha/);
    expect(scopeReply(f, "hi")).toMatch(/ब्रीफ़ में नहीं था/);
    expect(scopeReply([], "en")).toMatch(/already in the brief/);
  });

  it("adding a finding to the brief goes through the same accept as replies", async () => {
    const s = await review(BAKERY);
    const f = checkScope(s.items, await found("Budget can go to ₹35,000."), "website", "m4");
    const r = { ...makeReply("paste", "Budget can go to ₹35,000."), id: "m4" };
    const p = asProposal(f[0], "m4");
    const s2 = acceptProposals(withReply(s, r, [p]).session, [p.key]);
    expect(s2.items.filter((i) => i.category === "budget")).toEqual([expect.objectContaining({ statement: "Budget: ₹35,000", source: "reply" })]);
  });

  it.each([
    ["Online ordering", "online ordering of cakes", true],
    ["Budget: ₹30,000", "Budget: ₹35,000", false],
    ["Blog", "Gallery / portfolio", false],
  ])("similar(%s, %s) = %s", (a, b, same) => {
    expect(similar(a, b)).toBe(same);
  });
});

describe("reminders and calendar", () => {
  it("reminds in the client's language, with the link", () => {
    expect(nudgeText({ lang: "en", noun: "website", url: "https://x/answer#a.b", answered: 0, total: 7 })).toMatch(/gentle reminder.*website.*https:\/\/x\/answer#a\.b$/);
    expect(nudgeText({ lang: "en", noun: "website", url: null, answered: 3, total: 7 })).toMatch(/4 questions are still open/);
    expect(nudgeText({ lang: "hinglish", noun: "website", url: null, answered: 0, total: 7 })).toMatch(/Namaste/);
    expect(nudgeText({ lang: "hi", noun: "website", url: null, answered: 6, total: 7 })).toMatch(/1 सवाल/);
  });

  it("finds a real delivery date, never a relative one", async () => {
    const s = await review(BAKERY);
    expect(deliveryDate(s.items, null, NOW)?.getDate()).toBe(10);
    const vague = await review("Need a website in 6 weeks.");
    expect(deliveryDate(vague.items, null, NOW)).toBeNull();
    expect(deliveryDate(vague.items, Date.UTC(2027, 1, 3, 6), NOW)?.getUTCDate()).toBe(3);
  });

  it("builds a Google Calendar link and an .ics file for an all-day event", () => {
    const d = new Date(2027, 0, 10);
    const url = googleCalendarUrl("Deliver: Bakery website", d, "From BriefReady");
    expect(url).toContain("dates=20270110%2F20270111");
    const ics = icsFile("Deliver: Bakery website, phase 1", d, "Line one\nLine two", NOW);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270110");
    expect(ics).toContain("SUMMARY:Deliver: Bakery website\\, phase 1");
    expect(ics).toContain("DESCRIPTION:Line one\\nLine two");
    expect(ics.split("\r\n")[0]).toBe("BEGIN:VCALENDAR");
  });
});

describe("importing a chat or email", () => {
  const android = [
    "17/12/26, 9:58 pm - Messages and calls are end-to-end encrypted. No one outside of this chat can read them.",
    "17/12/26, 10:01 pm - Priya Salon: hey can u make a website for my salon?",
    "17/12/26, 10:02 pm - Priya Salon: want online booking",
    "and show prices",
    "17/12/26, 10:03 pm - Me: Sure! What's your budget?",
    "17/12/26, 10:05 pm - Priya Salon: <Media omitted>",
    "17/12/26, 10:06 pm - Priya Salon: around 20k",
  ].join("\n");
  const iphone = "[17/12/26, 10:01:32 PM] Rohit: Bhai coaching class ki website chahiye\n[17/12/26, 10:02:10 PM] Rohit: Budget 15 hazaar\n[17/12/26, 10:03:00 PM] Asha: Ok";

  it("reads an Android export, joining multi-line messages and skipping media and system lines", () => {
    const m = parseWhatsApp(android);
    expect(m.map((x) => x.name)).toEqual(["Priya Salon", "Priya Salon", "Me", "Priya Salon"]);
    expect(m[1].text).toBe("want online booking\nand show prices");
    expect(chatText(m, "Priya Salon")).toBe("hey can u make a website for my salon?\nwant online booking\nand show prices\naround 20k");
  });

  it("reads an iPhone export and lists the people in order", () => {
    const f = importText(iphone, "WhatsApp Chat with Rohit.txt");
    expect(f.kind).toBe("whatsapp");
    expect(f.people.map((p) => p.name)).toEqual(["Rohit", "Asha"]);
  });

  it("reads a quoted-printable email, keeping the subject and dropping the quoted thread and signature", () => {
    const eml = [
      "From: Neha <neha@example.com>",
      "To: me@example.com",
      "Subject: =?UTF-8?Q?Website_for_Glow_Studio?=",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: quoted-printable",
      "",
      "Hi, we need a website with booking. Budget =E2=82=B925,000.",
      "Thanks",
      "-- ",
      "Neha | Glow Studio",
      "",
      "On Mon, 14 Dec 2026, you wrote:",
      "> Hi Neha, what do you need?",
    ].join("\r\n");
    const text = parseEmail(eml);
    expect(text).toBe("Website for Glow Studio\n\nHi, we need a website with booking. Budget ₹25,000.\nThanks");
    expect(importText(eml, "lead.eml").kind).toBe("email");
  });

  it("takes the plain-text part of a multipart email", () => {
    const eml = [
      "Subject: App",
      'Content-Type: multipart/alternative; boundary="b1"',
      "",
      "--b1",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: base64",
      "",
      btoa("We need an Android app."),
      "--b1",
      "Content-Type: text/html",
      "",
      "<p>We need an <b>Android</b> app.</p>",
      "--b1--",
    ].join("\n");
    expect(parseEmail(eml)).toBe("App\n\nWe need an Android app.");
  });

  it("leaves a plain note as it is", () => {
    expect(importText("Need a logo for my cafe.", "note.txt")).toMatchObject({ kind: "text", text: "Need a logo for my cafe." });
  });
});
