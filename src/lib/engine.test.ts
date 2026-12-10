import { describe, expect, it } from "vitest";
import { analyseRequest } from "./analyse";
import { composeBrief, composeChecklist, composeQuestions, TBC } from "./compose";
import { DECISIONS } from "./decisions";
import { maskContacts } from "./rules";
import { SAMPLES } from "./samples";
import { locateQuote } from "./verify";
import { deliverableNoun, newSession, progressOf, timeLeft } from "./session";
import { findVagueTerms } from "./vague";

const NOW = new Date("2026-12-10T10:00:00+05:30");
const sample = (id: string) => SAMPLES.find((s) => s.id === id)!.text;

describe("locateQuote", () => {
  const text = "Hi! We need a modern  website for our bakery, quickly please.";
  it("finds exact quotes", () => {
    expect(locateQuote(text, "website for our bakery")).toEqual([22, 44]);
  });
  it("tolerates case, spacing and surrounding quote marks", () => {
    expect(locateQuote(text, "“Modern website”")).not.toBeNull();
  });
  it("rejects paraphrases and invented text", () => {
    expect(locateQuote(text, "a 5-page website")).toBeNull();
    expect(locateQuote(text, "bakery site")).toBeNull();
  });
});

describe("vague terms", () => {
  it("flags style and timing words", () => {
    const terms = findVagueTerms(sample("problem-statement")).map((h) => h.term.toLowerCase());
    expect(terms).toEqual(["modern", "quickly"]);
  });
  it("prefers the longest phrase", () => {
    const hits = findVagueTerms("Bhai ek simple sa site bana do jaldi se");
    expect(hits.map((h) => h.term)).toEqual(["simple sa", "jaldi se"]);
  });
});

describe("masking", () => {
  it("hides emails and phone numbers", () => {
    const out = maskContacts("Mail me at a.b@shop.in or call +91 98765 43210.");
    expect(out.text).toBe("Mail me at [email hidden] or call [phone hidden].");
    expect(out.count).toBe(2);
  });
});

describe("rules-only analysis", () => {
  it("handles the problem-statement example", async () => {
    const r = await analyseRequest(sample("problem-statement"), { now: NOW });
    expect(r.mode).toBe("rules");
    const confirmed = r.items.filter((i) => i.label === "confirmed");
    expect(confirmed.map((i) => i.statement)).toEqual(["Website"]);
    const unclear = r.items.filter((i) => i.label === "unclear").map((i) => i.quote);
    expect(unclear).toEqual(["modern", "quickly"]);
    // Every decision is accounted for.
    for (const d of DECISIONS) expect(r.items.some((i) => i.category === d.id)).toBe(true);
  });

  it("never puts unconfirmed details into the brief", async () => {
    const r = await analyseRequest(sample("problem-statement"), { now: NOW });
    const brief = composeBrief(r.items);
    const deadline = brief.find((f) => f.category === "deadline")!;
    expect(deadline.value.startsWith(TBC)).toBe(true);
    expect(brief.find((f) => f.category === "budget")!.value).toBe(TBC);
  });

  it("finds budget, features and content in the bakery request", async () => {
    const r = await analyseRequest(sample("bakery"), { now: NOW });
    const st = r.items.filter((i) => i.label === "confirmed").map((i) => i.statement);
    expect(st).toContain("Budget approx. ₹40,000");
    expect(st).toContain("Menu");
    expect(st).toContain("Online ordering");
    expect(st).toContain("Client provides the photos");
  });

  it("reads explicit dates and approvals in the clinic request", async () => {
    const r = await analyseRequest(sample("clinic"), { now: NOW });
    const deadline = r.items.find((i) => i.category === "deadline")!;
    expect(deadline.label).toBe("confirmed");
    expect(deadline.quote).toContain("15 March 2027");
    expect(r.items.some((i) => i.category === "responsibilities" && i.label === "confirmed")).toBe(true);
    expect(r.items.find((i) => i.category === "platforms")!.statement).toBe("Android and iOS");
  });

  it("every quote is a real substring at its span", async () => {
    for (const s of SAMPLES) {
      const r = await analyseRequest(s.text, { now: NOW });
      for (const it of r.items) {
        if (it.label === "missing") {
          expect(it.span).toBeNull();
          continue;
        }
        expect(r.request.slice(it.span![0], it.span![1])).toBe(it.quote);
      }
    }
  });
});

describe("AI path with verification", () => {
  it("drops AI items whose quote is not in the request", async () => {
    const r = await analyseRequest(sample("problem-statement"), {
      now: NOW,
      ai: async () => ({
        model: "fake",
        items: [
          { category: "deliverable", label: "confirmed", statement: "A website", quote: "website", reason: "Stated", question: "" },
          { category: "size", label: "confirmed", statement: "Five pages", quote: "5 pages", reason: "Invented", question: "" },
          { category: "deadline", label: "confirmed", statement: "Two weeks", quote: "within two weeks", reason: "Invented", question: "" },
        ],
      }),
    });
    expect(r.mode).toBe("ai");
    expect(r.stats.droppedQuotes).toBe(2);
    expect(r.items.find((i) => i.category === "size")!.label).toBe("missing");
    expect(r.items.find((i) => i.category === "deadline")!.label).toBe("unclear");
  });

  it("downgrades a confirmed item that rests on a vague word", async () => {
    const r = await analyseRequest("Make it look modern.", {
      now: NOW,
      ai: async () => ({
        model: "fake",
        items: [{ category: "style", label: "confirmed", statement: "Modern look", quote: "look modern", reason: "", question: "" }],
      }),
    });
    const style = r.items.find((i) => i.category === "style")!;
    expect(style.label).toBe("unclear");
    expect(style.question.length).toBeGreaterThan(10);
  });

  it("falls back to rules when the AI fails", async () => {
    const r = await analyseRequest(sample("injection"), {
      now: NOW,
      ai: async () => {
        throw new Error("down");
      },
    });
    expect(r.mode).toBe("rules");
    expect(r.notice).toMatch(/built-in rules/);
    expect(r.items.filter((i) => i.label === "confirmed").map((i) => i.statement)).toEqual(["Landing page"]);
  });
});

describe("questions and checklist", () => {
  it("ranks scope, price and timing questions first", async () => {
    const r = await analyseRequest(sample("problem-statement"), { now: NOW });
    const qs = composeQuestions(r.items);
    expect(qs[0].tier).toBe(1);
    expect(qs.at(-1)!.tier).toBe(3);
    expect(new Set(qs.map((q) => q.category)).size).toBe(qs.length);
  });
  it("lists confirmed work and open decisions", async () => {
    const r = await analyseRequest(sample("bakery"), { now: NOW });
    const list = composeChecklist(r.items);
    expect(list.some((e) => e.kind === "deliver")).toBe(true);
    expect(list.some((e) => e.kind === "confirm" && e.text.includes("deadline"))).toBe(true);
  });
});

describe("fixes found by persona testing", () => {
  const confirmed = async (text: string) =>
    (await analyseRequest(text, { now: NOW })).items.filter((i) => i.label === "confirmed");
  const unclearQuotes = async (text: string) =>
    (await analyseRequest(text, { now: NOW })).items.filter((i) => i.label === "unclear").map((i) => i.quote?.toLowerCase());

  it("treats festival deadlines as timing to clarify", async () => {
    expect(await unclearQuotes("need it before diwali")).toContain("before diwali");
  });
  it("recognises photos from the client's Instagram", async () => {
    const c = await confirmed("my insta has pics u can use");
    expect(c.some((i) => i.category === "content")).toBe(true);
  });
  it("recognises Shopify stores and menu card designs as deliverables", async () => {
    expect((await confirmed("We need a Shopify store")).map((i) => i.statement)).toContain("Online store (e-commerce site)");
    const menu = await confirmed("ek logo aur menu card design chahiye");
    expect(menu.map((i) => i.statement)).toContain("Menu card design");
    expect(menu.some((i) => i.category === "features")).toBe(false);
  });
  it("reads a budget written without a currency symbol", async () => {
    const c = await confirmed("Budget 8-10k hai.");
    expect(c.find((i) => i.category === "budget")?.statement).toBe("Budget: 8-10k");
  });
  it("flags “fast” as vague", async () => {
    expect(await unclearQuotes("Keep it fast.")).toContain("fast");
  });
});

describe("progress and countdown", () => {
  const H = 3600_000;
  it("formats time left in plain words", () => {
    expect(timeLeft(2 * 24 * H + 5 * H, 0)).toBe("2 days 5 hours");
    expect(timeLeft(3 * H + 12 * 60_000, 0)).toBe("3 hours 12 minutes");
    expect(timeLeft(18 * 60_000, 0)).toBe("18 minutes");
    expect(timeLeft(30_000, 0)).toBe("under a minute");
    expect(timeLeft(-1, 0)).toBeNull();
  });
  it("counts ticked checkpoints and names the deliverable", async () => {
    const s = newSession(await analyseRequest(sample("bakery"), { now: NOW }));
    const before = progressOf(s);
    expect(before.done).toBe(0);
    expect(before.total).toBeGreaterThan(3);
    const first = (await import("./session")).deriveChecklist(s)[0].id;
    const after = progressOf({ ...s, checklist: { ...s.checklist, done: { [first]: true } } });
    expect(after.done).toBe(1);
    expect(after.percent).toBe(Math.round(100 / before.total));
    expect(deliverableNoun(s)).toBe("website");
  });
});

