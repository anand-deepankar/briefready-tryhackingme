# BriefReady

**Turn a vague project request into a brief you can trust. Every fact is quoted, every gap becomes a question, and nothing is assumed.**

Team **Byte by Byte**, TryHackingMe Hackathon, Final Round

**Live app:** https://briefready-tryhackingme.vercel.app

---

## The problem

Freelancers and small teams get project requests like *“Build a modern website quickly.”* The request leaves out the pages, features, content, deadline and budget, and what “done” means. Each side fills the gaps with its own assumptions, and the mismatch shows up late as rework, unpaid work and disputes. A tool that “helpfully” fills those gaps makes things worse, because a guess then looks like an agreed fact.

## Try it in two minutes

1. Open the live app, pick **Try an example…** (or paste any request, in English, Hinglish or Hindi) and press **Review this request**.
2. Click a highlight in the original request to see its point. Change anything that’s wrong.
3. If the request is for a store, an app or a logo, check that **Project type** says so. If not, switch it with one click and watch the Missing points change.
4. Open **Questions**, then **Send as answer link**, then **Create answer link**. Open the link on your phone or in a private window, answer a couple of questions as the client and press **Send answers**.
5. Back in **Replies**, press **Check for answers**, then **Accept** an answer. The point turns Confirmed with the client’s words, and the brief, checklist, questions, progress and sketch all update.

No account is needed for any of this.

### Demo owner account (for judges and testers)

Some things only the owner can do: change or delete a saved request, set a delivery date and tick off progress that people following the project see live, and reply to clients' messages. To try them, use the **demo owner account**. Its password is shown on the site under the request box and in **Previous requests**:

| Account | Password | Where to sign in |
|---|---|---|
| Demo owner | `briefready-demo` | The **Sign in as the demo owner** button on the start page, or in **Previous requests** |

The demo owner works in a sandbox. It can change and delete only requests saved while signed in as the demo (they're marked **Demo**), and its inbox shows only demo messages. It can't change anyone else's requests or read real clients' messages. To message the demo inbox as a client, open `/?demo` in a private window.

A quick tour as the demo owner:

1. Sign in as the demo owner, tick **Add this request to the shared history** and review a request.
2. Change a point, set a delivery date and tick a checklist item; it saves automatically.
3. Open the same request from **Previous requests** in a private window: that's the client's live view, which updates on its own.
4. In the private window, open `/?demo` and send a message; reply to it from the demo inbox (the **Messages** button).

## What BriefReady does

Paste one request and you get, in seconds:

1. **A side-by-side review.** The original request is on the left with highlights. Every point is on the right, labelled **Confirmed**, **Unclear** or **Missing**, with the client’s exact words. Click a highlight to jump to its point, or **Show in request** to jump back.
2. **Checks that fit the job.** Websites, online stores, mobile apps and branding/design work each have their own decisions. A store is asked about payments, delivery and returns, an app about logins, an admin panel and app-store publishing, and a logo about file formats and usage rights. The type is detected from the request, and you can change it in one click.
3. **An editable draft brief.** Only confirmed details are filled in. Everything else reads **“To be confirmed”**.
4. **A deliverables checklist**: what was confirmed to deliver, plus what to confirm before starting.
5. **Prioritised client questions**: at most 7 shown, ranked by impact on scope, price and timeline. You can copy them as an email or chat message **in English, Hinglish or Hindi**, with the English kept alongside for you.
6. **The client-reply loop.** Send the client a private answer link, or paste their reply. Each answer is checked the same way as the request: a clear answer becomes Confirmed with a quote from the reply, and a still-vague answer stays Unclear. You accept or reject each change, and nothing changes until you do.
7. **Client asking for more?** Paste a later message and BriefReady sorts each ask: already in the brief, a new ask outside it, a change to something agreed (showing what it was), an answer to an open point, or still unclear. It drafts a reply in the client’s language, and you can add any ask to the brief.
8. **A quote from the brief.** The confirmed scope becomes quote lines, and you type every price; BriefReady never guesses one. You get totals with optional GST and a check against the client’s budget. Open decisions are listed as not included until agreed, so they can’t creep in.
9. **Print or save as PDF**: the brief and the quote as clean A4 documents.
10. **What changed**: a history of every change to the brief, with before and after, and whether it came from the client or from you.
11. **Upload a chat or email**: drop in a WhatsApp chat export or an email file and pick whose messages are the client’s. Files are read in the browser, not uploaded.
12. **Reminders, alerts and the calendar**: a ready-to-send reminder for a client who hasn’t answered, an optional browser alert when they do, and the delivery date for Google Calendar, Apple Calendar or Outlook.
13. **Light or dark**: an ivory light theme alongside the mahogany one.
14. **A rough project sketch**: a wireframe of the site, store, app or design built **only from confirmed details**. Open decisions show as hatched “to be confirmed” blocks.
15. **Live project progress**: the checklist doubles as checkpoints, with a progress bar and a delivery countdown that people following the project see update on their own.
16. **Private messages** between a client and the owner, with live replies and a link to continue the conversation on another device.
17. **Previous requests**: an opt-in shared history. Anyone can open these requests read-only. Only the owner, signed in with a password, can change or delete them.

Everything is editable: labels, wording, brief lines, checklist items and questions. Your edits are marked, and every section has copy buttons.

## Round 3: the three improvements

These are the three improvements committed at the end of Round 2, delivered as written.

| Committed | Delivered |
|---|---|
| **1. Client-reply loop.** A private answer link per request where the client answers in place, or the freelancer pastes the reply. Answers checked like requests. Answered points turn Confirmed with a quote from the reply; vague answers stay Unclear; everything updates once the owner approves. | **Done.** The client gets a phone-first answer page in their own language, with one-tap “Not sure yet” and “You decide”, drafts saved on their device, and protection against double submits. A pasted reply goes through the same rules, AI and quote check as a request. Numbered replies (“1. 25k 2. by 15 Jan”) are matched to the questions in order. A budget needs an amount and a deadline needs a date; “not sure yet” stays open; “you decide” is flagged as left to you. Accept or reject each change, or accept all clear answers at once. A new budget or deadline replaces the old one, and rejected answers don’t come back. Only hashes of the link keys are stored, the questions and answers expire after 30 days, and history viewers never see raw replies. |
| **2. Decision maps per project type.** Websites, online stores, mobile apps and branding/design each with their own decisions, questions, checklists and sketches. Type detected from the confirmed deliverable and changeable in one click. | **Done.** Website 12 decisions; store 14 (adds payments, delivery and shipping, returns and refunds); app 15 (adds Android/iOS and offline use, sign-up and login, admin panel, app-store publishing); design 10 (adds file formats and usage rights, drops platforms and hosting). Each type has its own labels (“Products and categories”, “Screens”, “Concepts and pieces”), priorities, checklist lines and sketch blocks. Switching type re-checks only the automatic Missing points and keeps everything you edited. Project type was detected correctly for 12 of 12 requests in the held-out evaluation. |
| **3. Hindi and Hinglish, both ways.** Devanagari and romanised Hinglish in the rules and quote checks, Hindi dates and amounts, and questions in the client’s language with English alongside. | **Done.** Language detection; Devanagari and Hinglish rules for deliverables, features, payments, content, platforms and sizes; amounts in words (“pachaas hazaar tak” becomes up to ₹50,000, “डेढ़ लाख” ₹1,50,000); durations (“do mahine mein”); Hindi month dates (“15 जनवरी 2027 तक”); Hindi and Hinglish vague words (“जल्दी”, “सस्ता सा”, “agle hafte”). Quote matching tolerates nukta and spelling variants. Every client question exists in English, Hinglish and Hindi (templates, not machine translation), and the answer page is in the client’s language too. Language was detected correctly for 12 of 12 held-out requests. |

**Added after that, on request:** the scope-change checker, the quote builder, printable brief and quote, brief history, reminders and answer alerts, delivery dates for calendars, reading WhatsApp chat exports and email files, and a light theme (items 7 to 13 above).

**Also since Round 2:** the results screen was reorganised so the review starts right after a compact header (it used to start below the fold, and a screen and a half down on phones), with a short three-step guide for first-time users. The client’s own vague words now rank above gaps of the same weight. A follow-up asks how to check quality words like “fast” and “SEO-friendly”. Client replies are hidden from shared-history viewers. Long pasted text tells you what was cut, and a damaged saved review no longer breaks the page.

## How it works

```
Pasted request (or a client's reply)
   │
   ▼
A. Pre-process (code)   mask personal details · detect language (English / Hinglish / Hindi) · keyword, amount and date rules
   │
   ▼
B. Extract (AI)         Groq openai/gpt-oss-120b, strict JSON schema: category, label, exact quote, reason, question
   │                    for a reply, the questions that were asked go with it · backup gpt-oss-20b · else rules only
   ▼
C. Verify (code)        each quote must exist in the text, or the point is dropped
   │                    vague words force “Unclear” · a quote reused for unrelated decisions is kept only where it fits
   ▼
D. Coverage (code)      detect the project type · every decision that type needs with no supporting text → “Missing”
   │
   ▼
E. Compose (code)       brief + checklist from Confirmed only · questions ranked by tier, in the chosen language
   │
   ▼
F. Reply loop           answers → proposed changes → owner accepts or rejects → review, brief, checklist, sketch update
```

**Why the hybrid?** Language models understand loose wording well, but they can produce plausible details that aren’t in the text. Steps C and D turn the problem statement’s key rule, *don’t present assumptions as facts*, into code that runs every time. The same steps check a client’s reply, so an answer can’t become a fact without the client’s own words behind it.

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router) + React 19 + TypeScript |
| Styling | Tailwind CSS 4; Cormorant Garamond + Manrope (self-hosted via Fontsource) |
| AI | Groq API: `openai/gpt-oss-120b` (structured outputs, strict mode), backup `openai/gpt-oss-20b` |
| Validation | Zod (AI output and every API body are rejected unless they match a schema) |
| Dates | chrono-node, plus our own Hindi and Hinglish date, duration and amount parsing |
| Tests | Vitest (unit tests, labelled evaluation) + Playwright (Python) browser and API suites |
| Hosting | Vercel |
| Storage | Upstash Redis (shared history, messages, answer links, rate limits); falls back to server memory. The working copy of a review stays in the user’s browser |
| Auth | Owner password → HMAC-signed, httpOnly, SameSite=Strict cookie. Answer links and chats use random keys, stored only as hashes |

## Privacy and security

- **Sharing is opt-in.** A checkbox under the request box, unticked by default, adds the request to the shared history. Without it, nothing is kept on the server.
- **Personal details are masked** before any text reaches the AI provider, the shared history, an answer link or browser storage. This covers emails, phone numbers, UPI IDs, GSTIN, PAN, Aadhaar, card and bank account numbers, IFSC codes, pasted passwords and API keys, and names or addresses the client labels. Budgets, dates, page counts and business names are left alone.
- **Answer links are private.** The link’s key sits after the `#`, so it never reaches server logs. The server keeps only a hash of it, plus the questions and the client’s answers (masked), for 30 days. Your review never leaves your browser. The client can’t delete the link or read anything else. Two open tabs can’t silently overwrite each other’s answers.
- **Only the owner can change or delete** saved requests. The server checks a signed cookie on every change, and five wrong passwords from one address lock sign-in for 15 minutes. Viewers of a saved request see the review, never the client’s raw replies or the answer link.
- **The demo owner is sandboxed.** Its cookie is signed separately and can never pass as the owner’s; every route checks it. It may change only requests saved in the demo, sees only demo messages, can’t read answer links without their key, and only its newest 25 demo requests are kept. `DEMO_PASSWORD` changes its password; `DEMO_ACCOUNT=off` turns it off. It's off automatically if its password would match the owner's.
- **Messages are private**: each conversation is tied to a random key kept in the client’s browser, stored only as a hash.
- **Rate limits are shared** by every server instance through Redis. The limits are 30 analyses, 15 messages, 10 answer links and 30 answer saves per 10 minutes per address. Keys are hashed, so no IP address is stored.
- **Groq** is used because its free tier needs no card and, per Groq, it doesn’t train on API inputs or keep inference data by default. The API key stays on the server.
- **Prompt-injection resistant.** Text is wrapped as data, output must match a strict schema, and quote verification means injected text can’t create unquoted “facts”.
- **Quotes stay private**: the quote is kept with your review. Viewers of a shared request never see it.
- **Uploaded chats and emails never leave the browser**: they're read on your device, and only the text you choose to review is sent, with personal details masked like any request.
- **Built-in examples reuse a stored AI result for 24 hours**, so the people trying them don’t use up the free Groq allowance. Nothing a visitor types is cached.

## Testing

Every suite passes on the submitted code. Details and how to run each one are in [docs/testing](docs/testing/README.md).

| Suite | Checks |
|---|---|
| Unit tests: rules (English, Hinglish, Hindi), amounts, dates, vague terms, masking, quote checks, coverage per project type, type switching, question languages, answer reading, accepting and rejecting replies, scope check, quote totals and budget, brief history, reminders, calendar files, chat and email import, owner and demo sign-in, rate limits, scoring | **203** (`npm test`) |
| Demo owner account: password on the site, one-click sign-in, sandbox rules for requests, messages and answer links, demo requests pruned, demo inbox end to end with a client in demo mode | **41** |
| New features in a real browser: chat and email upload, calendar link and .ics, printed brief and quote (their PDF text checked), brief history, quote builder, scope checker, reminder, answer alerts and tab count, light theme, axe scans in both themes | **45** |
| Client-reply loop in a real browser: link, answer page on a phone, double clicks, drafts, bad and deleted links, proposals, accept/reject, reload, pasted replies, Hinglish, accessibility scan | **37** |
| Answer links across two server instances on shared storage: hashed keys, 30-day expiry, version conflicts, masking, limits, deletion, owner autosave, privacy for viewers (no replies, links or quotes) | **34** |
| Robustness: empty, over-long, hostile and gibberish input, offline and broken server responses, double clicks, refresh, damaged saved data, the answer page offline | **21** |
| Persona walkthroughs (simulated, see below) | **42** |
| Shared-history permissions | **31** |
| Multi-server rate limits and history, Redis down | **21** |
| Private messages, including continuing on another device | **19** |
| Live progress | **13** |
| Example cache | **8** |

**Labelled evaluation.** A new **held-out set** of 12 requests (websites, stores, apps and design jobs, 4 each in English, Hinglish and Hindi, 153 labels) was written and labelled before the app ever saw it. On the first run, in rules-only mode:

- 0 quotes were not in the request, and 0 facts were invented.
- 98.5% of missing decisions were caught, and 100% of confirmed points were right.
- Overall label accuracy was 88.2%, and 84.2% of vague phrases were caught.
- Project type and language were both detected correctly for 12 of 12 requests.

Its misses became general rules with tests. The method, every miss, the after-fix numbers and the caveats are in [eval/README.md](eval/README.md). On the original 12-request set, live AI mode measured 91% label accuracy, 87.3% missing recall and 100% vague recall (Round 2).

**Honest limits.** The personas are invented and scripted, not real users. Testing with real freelancers hasn’t happened yet (see the roadmap). The AI path is tested against a mock Groq server and was checked live on a few requests. The free tier’s rate limits make a large live AI run impractical.

## Run it locally

You need Node.js 20.9 or later.

```bash
git clone https://github.com/anand-deepankar/briefready-tryhackingme.git
cd briefready-tryhackingme
npm install
cp .env.example .env.local     # optional: paste a free Groq key from console.groq.com
npm run dev                    # http://localhost:3000
npm test                       # unit tests
npm run eval                   # labelled evaluation (rules-only, offline); EVAL_SET=v2 for the held-out set
```

With no keys at all, the app runs in rules-only mode and keeps the history, messages and answer links in memory. Every feature works this way, including the reply loop and the demo owner account (password `briefready-demo`). `OWNER_PASSWORD` in `.env.local` turns on the real owner's sign-in.

## Deploy (Vercel)

1. Import this repository in Vercel.
2. **Settings → Environment Variables:**
   - Add `GROQ_API_KEY` (free at console.groq.com).
   - Add `OWNER_PASSWORD` (any strong password). It signs the owner cookie, so changing it signs the owner out everywhere.
   - Optionally add `OWNER_WHATSAPP` (with country code) and `OWNER_EMAIL` to show direct-contact buttons.
   - Optionally set `DEMO_PASSWORD` to change the demo owner's password (default `briefready-demo`), or `DEMO_ACCOUNT=off` to turn the demo off.
3. **Shared storage** keeps the history, messages and answer links, and lets rate limits work across server instances:
   - Go to **vercel.com/marketplace/upstash**, then **Install**, then **Create New Upstash Account**.
   - Choose **Upstash for Redis**, keep the suggested region, and pick the **Free** plan.
   - When connecting it to the project, leave **Connection Name** empty, so the variables are named `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
4. **Redeploy**. After that, every push to `main` redeploys automatically.
5. **Check it:** open `/api/requests` in a private window. It should show `"storage":"shared"` and `"ownerConfigured":true`.

## Project structure

```
src/app/page.tsx                  page shell (header, footer)
src/app/answer/page.tsx           the client's answer page (not indexed)
src/app/api/analyse/route.ts      analyse a request, or check a client's reply (kind: "reply")
src/app/api/replies/              make an answer link; read, answer and delete it
src/app/api/requests/             history list, open, owner edit and delete
src/app/api/owner/                owner sign-in and sign-out
src/app/api/messages/             private client conversations and the owner inbox
src/components/                   BriefReadyApp (state), OriginalText, ReviewTab, OutputTabs, RepliesTab, AnswerForm, QuoteTab,
                                  PrintSheets, FileImport, ThemeToggle, ProjectTypePicker, NextSteps, ProgressPanel,
                                  ProjectSketch, HistoryModal, MessageWidget
src/lib/decisions.ts              every decision, its tier and question in 3 languages; the map for each project type
src/lib/language.ts               English / Hinglish / Hindi detection
src/lib/hindi.ts                  Hindi and Hinglish numbers, amounts, durations and dates
src/lib/rules.ts                  keyword, amount and date rules
src/lib/vague.ts                  vague-term list (English, Hinglish, Hindi)
src/lib/privacy.ts                personal-detail masking
src/lib/llm.ts                    Groq call, prompt and JSON schema
src/lib/verify.ts                 quote verification, misfiled quotes, coverage per type
src/lib/compose.ts                brief, checklist, questions and copy formats
src/lib/reply.ts                  reading answers, proposals, accepting them into the review
src/lib/scope.ts                  sorting a later client message against the brief, and the reply to send
src/lib/quote.ts                  quote lines from confirmed scope, totals, GST, budget check, exclusions
src/lib/changes.ts                brief history: what changed, when and why
src/lib/importFile.ts             WhatsApp chat exports and email files
src/lib/calendar.ts, nudge.ts     delivery date for calendars; reminder text
src/lib/session.ts                one review and everything done to it
src/lib/sketch.ts                 the rough project sketch
src/lib/server/                   storage for history, messages and answer links; owner sign-in; validation; limits
eval/                             labelled evaluation sets, runner and results
docs/testing/                     browser and API test suites, mocks and results
```

## Roadmap

1. **Real freelancer testing.** We’ll run [the test kit](docs/testing/real-user-kit.md) with 5 freelancers who get requests on WhatsApp, measure time to a sendable set of questions, and fix what they trip on. This is the most important gap.
2. **Measure the AI path on the held-out set** with a paid key, so the numbers aren’t limited by the free tier, and record which model answered each request.
3. **Send from where the work happens**: share the answer link straight to WhatsApp Business, and get notified when a client answers.
4. **Accounts for teams**: projects that follow a freelancer across devices, instead of living in one browser.
5. **Client sign-off**: a link where the client approves the final brief and quote with one tap, kept as a record.
6. **More languages and project types**: Tamil, Marathi and Bengali templates; video editing and marketing retainers.

## Team

| Member | Role |
|---|---|
| Deepankar Anand | Product, research and documentation |
| Juwariyah Anam | Frontend and UX |
| Suhani Koul | AI pipeline and quality |

## AI disclosure

Large parts of this codebase were written with help from an AI coding assistant (Claude, by Anthropic). Commits it helped with carry a `Co-Authored-By: Claude` line. The team directed the work, reviewed the code and is responsible for it. At runtime, the app uses Groq-hosted open-weight models for analysis, as described above. All example requests in the app are invented for demonstration.
