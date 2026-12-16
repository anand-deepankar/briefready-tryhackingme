import { describe, expect, it } from "vitest";
import { analyseRequest } from "./analyse";
import { composeBrief, composeChecklist, composeQuestions, TBC } from "./compose";
import { PROJECT_MAPS } from "./decisions";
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

  it.each([
    ["GSTIN 27AAPFU0939F1ZV for invoices", "GSTIN [GST number hidden] for invoices"],
    ["PAN: ABCDE1234F", "PAN: [PAN hidden]"],
    ["Aadhaar 1234 5678 9012", "Aadhaar [ID number hidden]"],
    ["aadhaar no: 123456789012", "aadhaar no: [ID number hidden]"],
    ["card 4111 1111 1111 1111 for the deposit", "card [card number hidden] for the deposit"],
    ["A/c no. 123456789012, IFSC HDFC0001234", "A/c no. [account number hidden], IFSC [IFSC hidden]"],
    ["pay the advance to sweetcrumbs@okaxis", "pay the advance to [UPI ID hidden]"],
    ["hosting login is admin, password: Hunter@123", "hosting login is admin, password: [password hidden]"],
    ["the cPanel password is bakery2024 ok", "the cPanel password is [password hidden] ok"],
    ["Address: 12, M.G. Road, Indiranagar, Bengaluru 560038. We open at 9.", "Address: [address hidden]. We open at 9."],
    ["our address is Shop 4, Sector 17. Please add a map.", "our address is [address hidden]. Please add a map."],
    ["My name is Priya Sharma and I run a salon", "My name is [name hidden] and I run a salon"],
    ["Hi, I'm Rohit from Glow Studio", "Hi, I’m [name hidden] from Glow Studio".replace("’", "'")],
    ["Contact person: Ravi", "Contact person: [name hidden]"],
    ["mera naam Rohit hai aur website chahiye", "mera naam [name hidden] hai aur website chahiye"],
    ["Please share a quote.\n\nRegards,\nNeha Kapoor\n[email hidden]", "Please share a quote.\n\nRegards,\n[name hidden]\n[email hidden]"],
    ["Let me know. Thanks, Arjun", "Let me know. Thanks, [name hidden]"],
  ])("hides personal details: %s", (input, expected) => {
    const out = maskContacts(input);
    expect(out.text).toBe(expected);
    expect(out.count).toBeGreaterThan(0);
  });

  it.each([
    "Need a 3-page site. Budget 8-10k, maybe ₹40,000 or Rs 1,50,000 max.",
    "Launch on 15 March 2027 or 2026-12-25, about 500 products, 10-12 pages, 1920x1080 banners.",
    "Follow us @sweetcrumbs, site sweetcrumbs.in, we are GST registered. Order ID 123456.",
    "Show our address and timings on the contact page, with a map.",
    "Address: show it in the footer.",
    "Token amount: 5000 paid. Login with OTP-based password reset.",
    "Password is required for the admin area. Users need a password: strong ones only.",
    "Business name: Sweet Crumbs. Shop name: Glow Studio.",
    "I am Looking for a developer. I'm Excited to start. This is Urgent.",
    "Add an account page for 10000 users, and an iPhone 15 layout.",
    "Thanks for the quick reply, we like it. Best of luck with the launch.",
  ])("leaves ordinary project wording alone: %s", (input) => {
    expect(maskContacts(input)).toEqual({ text: input, count: 0 });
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
    for (const id of PROJECT_MAPS.website.required) expect(r.items.some((i) => i.category === id)).toBe(true);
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

describe("vague terms found by the labelled evaluation", () => {
  it.each([
    ["Something fun and colourful.", "fun"],
    ["We need it by Friday.", "by Friday"],
    ["Budget is flexible but we don't want to spend much.", "Budget is flexible"],
    ["Budget is flexible but we don't want to spend much.", "don't want to spend much"],
    ["agle hafte tak chahiye", "agle hafte"],
  ])("flags %s", (text, term) => {
    expect(findVagueTerms(text).map((h) => h.term.toLowerCase())).toContain(term.toLowerCase());
  });

  it.each(["Funding comes later.", "A fully flexible layout grid is not needed.", "Friday specials menu page"])(
    "leaves %s alone where it isn't vague",
    (text) => {
      const hits = findVagueTerms(text).map((h) => h.term.toLowerCase());
      expect(hits).not.toContain("fun");
      expect(hits).not.toContain("by friday");
      expect(hits.some((h) => h.includes("flexible"))).toBe(false);
    },
  );
});
