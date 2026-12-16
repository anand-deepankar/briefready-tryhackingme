import { describe, expect, it } from "vitest";
import { analyseRequest } from "./analyse";
import { classifyAnswer, proposalsFromAnalysis, proposalsFromNote, splitNumberedReply, type Proposal } from "./reply";
import { acceptProposals, deriveBrief, deriveChecklist, deriveQuestions, newSession, rejectProposals, withReply } from "./session";
import { makeReply } from "./reply";

const NOW = new Date("2026-12-17T10:00:00+05:30");
const c = (category: Parameters<typeof classifyAnswer>[0], answer: string, type: Parameters<typeof classifyAnswer>[2] = "website") =>
  classifyAnswer(category, answer, type, "reply1");

describe("reading one answer", () => {
  it.each([
    ["budget", "25k", "confirmed", "Budget: ₹25,000"],
    ["budget", "around ₹40,000", "confirmed", null],
    ["budget", "pachaas hazaar tak", "confirmed", "Budget: up to ₹50,000"],
    ["budget", "reasonable", "unclear", null],
    ["budget", "whatever is fair", "unclear", null],
    ["deadline", "15 January", "confirmed", null],
    ["deadline", "in 6 weeks", "confirmed", null],
    ["deadline", "asap", "unclear", null],
    ["deadline", "jaldi", "unclear", null],
    ["deadline", "whenever it's done well", "unclear", null],
    ["style", "Pink and gold, like our Instagram page", "confirmed", "Style direction: Pink and gold, like our Instagram page"],
    ["style", "something modern", "unclear", null],
    ["platforms", "Android only", "confirmed", null],
    ["features", "Booking, gallery and a contact form", "confirmed", null],
  ] as const)("%s ← %s", (category, answer, label, statement) => {
    const p = c(category, answer)!;
    expect(p.label).toBe(label);
    expect(p.quote).toBe(answer);
    if (statement) expect(p.statement).toBe(statement);
  });

  it.each(["not sure", "Don't know yet", "pata nahi", "पता नहीं", "?", "later"])("%s is not a decision", (answer) => {
    expect(c("budget", answer)!.label).toBe("open");
  });

  it.each(["You decide", "up to you", "aap decide karo", "jo aapko theek lage", "आप तय कर लीजिए"])("%s is left to the freelancer", (answer) => {
    const p = c("style", answer)!;
    expect(p.label).toBe("unclear");
    expect(p.reason).toMatch(/left this to you/);
  });

  it("an empty answer proposes nothing", () => {
    expect(c("budget", "   ")).toBeNull();
  });

  it("quotes a long answer by its sentence, not all of it", () => {
    const long = `${"We have thought about this a lot and discussed it with the family. ".repeat(3)}The budget is ₹60,000 including hosting. ${"Thanks again for asking all this. ".repeat(3)}`;
    const p = c("budget", long)!;
    expect(p.label).toBe("confirmed");
    expect(long).toContain(p.quote);
    expect(p.quote.length).toBeLessThan(long.length);
    expect(p.quote).toMatch(/₹60,000/);
  });

  it("the same answer always gives the same key; a changed answer gives a new one", () => {
    expect(c("budget", "25k")!.key).toBe(c("budget", " 25k ")!.key);
    expect(c("budget", "25k")!.key).not.toBe(c("budget", "30k")!.key);
  });
});

describe("numbered replies and notes", () => {
  const qs = [
    { id: "q-budget", category: "budget" as const, text: "What is your budget?" },
    { id: "q-deadline", category: "deadline" as const, text: "When do you need it?" },
    { id: "q-style", category: "style" as const, text: "What style?" },
  ];
  it("matches numbered answers to the questions in order", () => {
    const parts = splitNumberedReply("Hi!\n1. 25k\n2) by 15 Jan\n3 - pink and gold", qs)!;
    expect(parts.map((p) => [p.category, p.answer])).toEqual([
      ["budget", "25k"],
      ["deadline", "by 15 Jan"],
      ["style", "pink and gold"],
    ]);
  });
  it("returns null for a reply that isn't numbered", () => {
    expect(splitNumberedReply("Budget is 25k and we need it by Jan.", qs)).toBeNull();
  });
  it("finds extra decisions in a free-text note", () => {
    const ps = proposalsFromNote("Also, we want it on Android and iOS. Budget is 30k.", "r");
    expect(ps.map((p) => p.category)).toEqual(expect.arrayContaining(["platforms", "budget"]));
  });
});

describe("approving changes from a reply", () => {
  const start = async () =>
    newSession(await analyseRequest("Need a modern website for my bakery quickly. Budget ₹15,000.", { now: NOW }));

  it("nothing changes until a proposal is accepted; then everything follows", async () => {
    const s0 = await start();
    const reply = makeReply("link", "Q: When?\nA: 15 January 2027");
    const deadline = classifyAnswer("deadline", "15 January 2027", "website", reply.id)!;
    const platforms = classifyAnswer("platforms", "Mostly phones", "website", reply.id)!;
    const { session: s1, added } = withReply(s0, reply, [deadline, platforms]);
    expect(added).toBe(2);
    expect(s1.items).toBe(s0.items);
    expect(s1.pendingProposals).toHaveLength(2);

    const s2 = acceptProposals(s1, [deadline.key]);
    const d = s2.items.filter((i) => i.category === "deadline");
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ label: "confirmed", source: "reply", replyId: reply.id, quote: "15 January 2027", span: null });
    expect(deriveBrief(s2).find((f) => f.category === "deadline")!.value).toMatch(/15 January 2027/);
    expect(deriveQuestions(s2).some((q) => q.category === "deadline")).toBe(false);
    expect(deriveChecklist(s2).length).toBeGreaterThan(0);
    expect(s2.pendingProposals).toHaveLength(1);

    const s3 = rejectProposals(s2, [platforms.key]);
    expect(s3.items).toBe(s2.items);
    expect(s3.pendingProposals).toHaveLength(0);
    // The same answer coming back (a reload) isn't proposed again.
    expect(withReply(s3, reply, [platforms]).added).toBe(0);
  });

  it("a still-vague answer stays Unclear and the question asks about the new words", async () => {
    const s0 = await start();
    const r = makeReply("link", "x");
    const p = classifyAnswer("style", "something premium", "website", r.id)!;
    const s = acceptProposals(withReply(s0, r, [p]).session, [p.key]);
    const style = s.items.filter((i) => i.category === "style");
    expect(style).toHaveLength(1);
    expect(style[0].label).toBe("unclear");
    expect(deriveQuestions(s).find((q) => q.category === "style")!.text).toMatch(/something premium/);
  });

  it("a new budget from the client replaces the old one; a new feature is added alongside", async () => {
    const s0 = await start();
    const r = makeReply("paste", "Budget can go to 20k. Also add online ordering.");
    const budget: Proposal = classifyAnswer("budget", "20k", "website", r.id)!;
    const s = acceptProposals(withReply(s0, r, [budget]).session, [budget.key]);
    const b = s.items.filter((i) => i.category === "budget");
    expect(b).toHaveLength(1);
    expect(b[0].statement).toBe("Budget: ₹20,000");
  });

  it("a point already in the review isn't proposed again", async () => {
    const s0 = await start();
    const r = makeReply("paste", "Budget ₹15,000");
    const dup: Proposal = { ...classifyAnswer("budget", "Budget ₹15,000", "website", r.id)!, statement: s0.items.find((i) => i.category === "budget")!.statement };
    expect(withReply(s0, r, [dup]).added).toBe(0);
  });

  it("a pasted reply is checked like a request: quotes come from the reply", async () => {
    const replyText = "Hi! Budget is 25k. We need it live by 20 January 2027. Pages: home, menu, contact.";
    const result = await analyseRequest(replyText, { now: NOW });
    const ps = proposalsFromAnalysis(result, "r9");
    expect(ps.length).toBeGreaterThan(0);
    for (const p of ps) expect(result.request).toContain(p.quote);
    expect(ps.map((p) => p.category)).toEqual(expect.arrayContaining(["budget", "deadline"]));
  });

  it("personal details are hidden in a stored reply", () => {
    expect(makeReply("paste", "Call me on 98765 43210 or mail a@b.com").text).not.toMatch(/98765|a@b\.com/);
  });
});
