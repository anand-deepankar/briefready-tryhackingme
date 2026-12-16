# Labelled evaluation

The Round 1 plan promised an evaluation script on a labelled test set. This is it: 12 invented client requests, each labelled by hand for all 12 decisions (144 labels), and a script that runs BriefReady on them and measures the Round 1 quality targets.

## What's here

- [`labelled.json`](labelled.json): the requests and their labels. English, Hinglish, a website, an online store, two apps, a logo, a landing page, a very vague request, a contradictory one, a prompt-injection attempt and one that answers every decision.
- [`run.eval.ts`](run.eval.ts) and [`../src/lib/evaluate.ts`](../src/lib/evaluate.ts): runs the app and scores it.
- `results-rules.json`, `results-ai.json`: the latest scores, with every output, so each number can be traced.
- [`raw-ai.json`](raw-ai.json): the AI-mode outputs as returned by the live site.

## How the labels were decided

For each decision:

- **C (Confirmed):** stated clearly enough to plan and price against. A calendar date or a fixed duration ("in 8 weeks", "do mahine mein") counts. So does an amount or a range, even with "around".
- **U (Unclear):** mentioned, but vague ("modern", "jaldi", "premium"), tied to a moving or unknown date ("before Diwali", "by Friday", "next month"), or contradicted elsewhere in the request.
- **M (Missing):** not mentioned at all.

The `vague` list holds the phrases a reviewer would ask the client about.

## How to run it

```bash
npm run eval                                        # rules-only mode, offline
EVAL_URL=https://briefready-tryhackingme.vercel.app npm run eval   # the deployed app
EVAL_FILE=eval/raw-ai.json npm run eval             # re-score saved outputs
```

A decision's result is Confirmed if any point for it is confirmed, otherwise Unclear if any is, otherwise Missing. A vague phrase counts as caught when an Unclear point quotes it.

## Results (11 December 2026)

| Measure | Round 1 target | Rules-only (before the fixes below) | Live AI mode |
|---|---|---|---|
| Quotes not found in the request | 0 | 0 | **0** |
| Missing decisions caught (recall) | ≥ 85% | 100% | **87.3%** |
| Vague phrases caught | ≥ 90% | 76.9% | **100%** |
| Label accuracy, all three labels | — | 86.1% | **91.0%** |
| Marked Missing that really were missing | — | 79.8% | 98.4% |
| Confirmed that really were confirmed | — | 100% | 95.1% |
| Never-mentioned decisions marked Confirmed | — | 0 | 2 |
| Vague decisions marked Confirmed | — | 0 | 1 |
| Seconds per request | < 15 s | under 0.1 | 0.75–3.2 |

**After fixing what it found.** The rules missed "fun", "by Friday" and "flexible", so we added those and a few close relatives (weekday deadlines, "agle hafte", money-only uses of "flexible", "don't want to spend much"), each with unit tests. Rules-only mode now catches 100% of the vague phrases and gets 87.5% of labels right. These terms came from this same set, so that figure is optimistic. In AI mode, the vague-word check should now also turn "by Friday" into Unclear even when the model confirms it, but that hasn't been re-measured live yet.

**Reading it.** Rules-only mode never claims too much (nothing it confirms is wrong) but misses things, so it marks too many decisions Missing. AI mode reads far more and catches every vague phrase. Its mistakes:

- **The contradictory request** (a "simple one-page site" that also needs a portal, blog and uploads) scored 5/12. The model reused the same phrase, "We need it by Friday", as an Unclear point for content, responsibilities, definition of done and after-launch, and took "by Friday" as a confirmed deadline.
- **The logo request:** "2 rounds of revisions" and "PNG and SVG" were also filed under features and technical setup. They're the client's real words, but in the wrong place.
- **Approximate sizes** ("about 40 products", "About 6 screens") came out Unclear, where we labelled them Confirmed. That's a reasonable difference of opinion.

## Limits, honestly

- The requests are invented, and the labels were written by our team with help from an AI assistant, not by independent labellers. A second labeller would disagree on some edge cases, such as approximate sizes.
- 12 requests is small. These numbers show direction, not precision.
- The AI run used the live site on Groq's free tier, which switches from `gpt-oss-120b` to `gpt-oss-20b` when the first model's rate limit is hit. This run didn't record which model answered each request, so the AI column is a mix of the two. Model output also varies between runs.
- The same 12 requests were used to find problems, so fixes made because of them will look better on this set than on new requests. A fresh set is needed before claiming an improvement.

## Round 3: a held-out set for project types and Hindi (17 December 2026)

[`labelled-v2.json`](labelled-v2.json) is a new set of 12 invented requests, written and labelled **before** the app was run on it: 3 websites, 3 online stores, 3 apps and 3 design jobs, with 4 each in English, Hinglish and Hindi (Devanagari). Each request is labelled only for the decisions its project type needs (website 12, store 14, app 15, design 10: 153 labels), plus its project type and language. Run it with `EVAL_SET=v2 npm run eval`.

Rules-only mode (no AI), so the numbers are a floor:

| Measure | First run (held out) | After fixes |
|---|---|---|
| Label accuracy, all three labels | **88.2%** | 96.7% |
| Missing decisions caught (recall) | **98.5%** | 98.5% |
| Marked Missing that really were missing | **80.7%** | 94.4% |
| Vague decisions marked Unclear | **81.3%** | 87.5% |
| Confirmed that really were confirmed | **100%** | 100% |
| Vague phrases caught | **84.2%** | 100% |
| Project type detected | **100%** | 100% |
| Language detected | **100%** | 100% |
| Never-mentioned decisions marked Confirmed | **0** | 0 |
| Quotes not found in the request | **0** | 0 |

**The first run is the honest number.** It's the only one measured on requests the rules had never seen. The misses were mostly ways of saying things the rules didn't know yet: shipping ("ship across India through Shiprocket", "delivery sirf Surat mein", "घर पर डिलीवरी"), content ("I'll write the text myself", "भेज दूँगी" with a chandrabindu), page lists ("home, services, about me and contact pages"), colour schemes ("रंग नीला और सफ़ेद", "colours like our logo") as a style decision, "कॉपीराइट" for usage rights, a staff dashboard as an admin panel, and "calm", "warm" and "इस महीने के आख़िर तक" as vague. We added each as a general rule with unit tests (including cases that must **not** match, such as "black and white photos" and "mobile app"). The "after fixes" column is now tuned on this set, so it's optimistic, the same caveat as above.

The same fixes also lifted the original set in rules-only mode to **94.4%** label accuracy, 100% missing recall and 100% vague recall ([`results-rules.json`](results-rules.json)).

**Still wrong after the fixes:** "100 se zyada sarees" and "लोगो और विज़िटिंग कार्ड" aren't read as sizes; "Print ke liye high quality file" isn't flagged as an unclear file format; "simple website" is filed as style, where we labelled it a vague size. The AI path handles these better, but it hasn't been measured on this set yet because the live site runs on Groq's free tier.

Results: [`results-v2-rules-first-run.json`](results-v2-rules-first-run.json) (held out) and [`results-v2-rules.json`](results-v2-rules.json) (after fixes).
