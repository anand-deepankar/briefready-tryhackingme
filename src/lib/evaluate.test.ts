import { describe, expect, it } from "vitest";
import { decisionLabel, score, type LabelledRequest, type OutputItem } from "./evaluate";
import { CATEGORY_IDS, type CategoryId } from "./types";

const allMissing = Object.fromEntries(CATEGORY_IDS.slice(0, 12).map((c) => [c, "M"])) as Record<CategoryId, "C" | "U" | "M">;

describe("evaluation scoring", () => {
  it("takes the strongest label per decision", () => {
    const items: OutputItem[] = [
      { category: "deadline", label: "unclear", quote: "soon" },
      { category: "deadline", label: "confirmed", quote: "1 March" },
      { category: "style", label: "unclear", quote: "modern" },
    ];
    expect(decisionLabel(items, "deadline")).toBe("C");
    expect(decisionLabel(items, "style")).toBe("U");
    expect(decisionLabel(items, "budget")).toBe("M");
  });

  it("counts recall, invented facts, vague phrases and stray quotes", () => {
    const labelled: LabelledRequest[] = [
      { id: "a", text: "A modern website by 1 March.", labels: { ...allMissing, deliverable: "C", style: "U", deadline: "C" }, vague: ["modern"] },
    ];
    const s = score(labelled, [
      {
        id: "a",
        analysedText: "A modern website by 1 March.",
        items: [
          { category: "deliverable", label: "confirmed", quote: "A modern website" },
          { category: "style", label: "unclear", quote: "modern" },
          { category: "budget", label: "confirmed", quote: "cheap" },
        ],
      },
    ]);
    expect(s.confusion.C.C).toBe(1);
    expect(s.confusion.C.M).toBe(1); // deadline missed
    expect(s.confirmedButMissing).toBe(1); // budget confirmed though never mentioned
    expect(s.vagueRecall).toBe(100);
    expect(s.quotesNotInText).toBe(1); // "cheap" isn't in the text
    expect(s.missingRecall).toBe(88.9); // 8 of the 9 never-mentioned decisions came out Missing
  });
});
