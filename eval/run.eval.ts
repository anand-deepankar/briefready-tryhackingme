/**
 * Runs BriefReady on the labelled set and scores it.
 *   npm run eval                                   rules-only mode, offline
 *   EVAL_URL=https://your-site npm run eval        the deployed app (AI mode if it has a key)
 *   EVAL_FILE=eval/raw-ai.json npm run eval        score outputs saved earlier
 * Results go to eval/results-<mode>.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { test } from "vitest";
import { analyseRequest } from "../src/lib/analyse";
import { report, score, toOutputItems, type LabelledRequest, type RunOutput } from "../src/lib/evaluate";
import type { AnalysisResult } from "../src/lib/types";

const { requests } = JSON.parse(readFileSync("eval/labelled.json", "utf8")) as { requests: LabelledRequest[] };

async function run(): Promise<{ mode: string; model: string | null; outputs: RunOutput[] }> {
  if (process.env.EVAL_FILE) {
    const saved = JSON.parse(readFileSync(process.env.EVAL_FILE, "utf8")) as { mode: string; model: string | null; outputs: RunOutput[] };
    return saved;
  }
  const outputs: RunOutput[] = [];
  let model: string | null = null;
  let mode = "rules";
  for (const r of requests) {
    let result: AnalysisResult;
    if (process.env.EVAL_URL) {
      const res = await fetch(`${process.env.EVAL_URL.replace(/\/$/, "")}/api/analyse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: r.text, save: false }),
      });
      if (!res.ok) throw new Error(`${r.id}: HTTP ${res.status}`);
      result = ((await res.json()) as { result: AnalysisResult }).result;
    } else {
      result = await analyseRequest(r.text, { apiKey: undefined });
    }
    mode = result.mode;
    model = result.model ?? model;
    outputs.push({ id: r.id, analysedText: result.request, items: toOutputItems(result.items) });
  }
  return { mode, model, outputs };
}

test("labelled evaluation", async () => {
  const { mode, model, outputs } = await run();
  const scores = score(requests, outputs);
  const name = mode === "ai" ? `AI mode, ${model}` : "Rules-only mode";
  console.log(`\n${report(name, scores)}\n`);
  for (const r of scores.perRequest) {
    const misses = r.wrong.map((w) => `${w.decision} ${w.expected}→${w.got}`).join(", ");
    console.log(`  ${r.id.padEnd(24)} ${r.correct}/12${misses ? `   ${misses}` : ""}`);
  }
  const file = `eval/results-${mode}.json`;
  writeFileSync(file, JSON.stringify({ ranAt: new Date().toISOString(), mode, model, scores, outputs }, null, 2) + "\n");
  console.log(`\nSaved ${file}`);
});
