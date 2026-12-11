# BriefReady

**Turn a vague project request into a brief you can trust. Every fact is quoted, every gap becomes a question, and nothing is assumed.**

Team **Byte by Byte** · TryHackingMe Hackathon, Round 2 (The Build)

**Live app:** https://briefready-tryhackingme.vercel.app

---

## The problem

Freelancers and small teams get project requests like *“Build a modern website quickly.”* Pages, features, content, deadline, budget and what “done” means are left out. Each side fills the gaps with its own assumptions, and the mismatch shows up late as rework, unpaid work and disputes. A tool that “helpfully” fills those gaps makes it worse, because a guess then looks like an agreed fact.

## What BriefReady does

Paste one request and get, in seconds:

1. **A side-by-side review.** The original request is on the left with highlights. Every point is on the right, labelled **Confirmed**, **Unclear** or **Missing**, with the client’s exact words. Clicking a highlight jumps to its point, and “Show in request” jumps back.
2. **An editable draft brief** covering 12 standard project decisions. Only confirmed details are filled in; everything else reads **“To be confirmed”**. The original request is quoted at the end.
3. **A deliverables checklist**: what was confirmed to deliver, plus what to confirm before starting.
4. **Prioritised client questions**: at most 7 shown, ranked by impact on scope, price and timeline, ready to copy as an email or chat message.

Everything is editable. You can change any label or wording, remove or add points, edit any brief line, tick checklist items, and reorder or add questions. Your edits are marked, and every section has copy buttons.

5. **A rough project sketch** at the bottom: a wireframe of how the website, app or design might look, built **only from confirmed details**. Anything still open shows as a hatched “to be confirmed” block, and the sketch fills in as points are confirmed.
6. **Live project progress**: the checklist doubles as checkpoints. As the owner ticks them, everyone following the project sees a progress bar move and a countdown to the expected delivery ("Sit tight: your website is coming in 2 days 5 hours"). Viewers’ pages refresh on their own every 15 seconds.
7. **Private messages**: a “Message us” button on every page. Clients leave their name, email or phone and a message (optionally about the request they’re viewing), and replies appear in the same chat. Only that client’s browser and the owner can see a conversation. Signed in, the owner gets an inbox with unread counts and tap-to-email, call or WhatsApp links. Optional direct WhatsApp and email buttons appear for clients if configured.
8. **Previous requests**: a pop-up listing every request added to the shared history. Anyone can open them (read-only) and review new ones. **Only the owner**, signed in with a password, can change or delete saved requests.

## Completed features (Round 2)

| Capability from the problem statement | Status |
|---|---|
| Accept one pasted request (8,000-character limit) and show the original alongside the review | ✅ |
| Extract deliverables, features, constraints, dates and responsibilities into 12 decision categories | ✅ |
| Label each point Confirmed / Unclear / Missing with the exact phrase it came from | ✅ |
| Flag vague terms (“modern”, “ASAP”, “cheap”, Hinglish “jaldi”, “simple sa”…) and unsettled decisions | ✅ |
| Editable brief and checklist built from confirmed details only, gaps marked “To be confirmed” | ✅ |
| Short, prioritised, copyable client questions (email or chat format) | ✅ |
| **Quote verification:** AI points whose quote isn’t in the request are dropped | ✅ |
| **12-point decision coverage:** anything not mentioned becomes Missing | ✅ |
| Rules-only fallback when the AI is unavailable, with a clear banner | ✅ |
| Personal details masked before analysis (contacts, ID and bank numbers, passwords, labelled names and addresses) | ✅ |
| Results saved in the browser only; works on mobile; keyboard and screen-reader friendly | ✅ |
| 8 built-in example requests, including Hinglish, contradictory and prompt-injection cases | ✅ |
| Rough project sketch (website, mobile app or design) from confirmed details only | ✅ |
| Shared “Previous requests” history; viewers read-only, owner can edit (auto-saved) and delete | ✅ |
| Owner sign-in: password, signed httpOnly cookie, login throttling; server enforces every permission | ✅ |
| Live progress: checkpoints, progress bar, delivery countdown, auto-refresh for viewers | ✅ |
| Private client-to-owner messages with live replies, unread badges and an owner inbox | ✅ |

## How it works

```
Pasted request
   │
   ▼
A. Pre-process (code)   mask emails/phones · vague-term list · keyword rules · date parsing (chrono-node)
   │
   ▼
B. Extract (AI)         Groq openai/gpt-oss-120b, strict JSON schema: category, label, exact quote, reason, question
   │                    backup: gpt-oss-20b · if both fail: rules only
   ▼
C. Verify (code)        each quote must exist in the request, or the point is dropped
   │                    vague words force “Unclear” · rule findings fill gaps the AI missed
   ▼
D. Coverage (code)      any of the 12 decisions with no supporting text → “Missing”
   │
   ▼
E. Compose (code)       brief + checklist from Confirmed only · questions ranked by tier
```

**Why the hybrid?** Language models understand loose wording well but can produce plausible details that aren’t in the text. Steps C and D turn the problem statement’s key rule, *don’t present assumptions as facts*, into code that runs every time.

The 12 decisions: deliverable, size, features, content and assets, style, platforms, deadline, budget, responsibilities and approvals, technical setup, definition of done, and after launch. Tier 1 (scope, price, time) questions are asked first.

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router) + React 19 + TypeScript |
| Styling | Tailwind CSS 4; Cormorant Garamond + Manrope (self-hosted via Fontsource) |
| AI | Groq API: `openai/gpt-oss-120b` (structured outputs, strict mode), backup `openai/gpt-oss-20b` |
| Validation | Zod (AI output is rejected unless it matches the schema) |
| Dates | chrono-node |
| Tests | Vitest (engine unit tests) + Playwright browser checks during development |
| Hosting | Vercel |
| Storage | Shared history in Upstash Redis (via Vercel Storage); falls back to temporary server memory. Working copy in the user’s browser |
| Auth | Owner password → HMAC-signed, httpOnly, SameSite=Strict cookie |

## Privacy and security

- **Sharing is opt-in.** A checkbox under the request box, unticked by default, adds the request to the shared history, which anyone using the site can view. The API also saves nothing unless asked to. Without the tick, nothing is kept on the server.
- **Personal details are masked** before any text reaches the AI provider, the shared history or browser storage: emails, phone numbers, UPI IDs, GSTIN, PAN, Aadhaar, card and bank account numbers, IFSC codes, pasted passwords and API keys, and names or addresses the client labels (“My name is…”, “Address: …”, email sign-offs). Ordinary wording such as budgets, dates, page counts, business names and social handles is left alone; [`src/lib/engine.test.ts`](src/lib/engine.test.ts) checks both sides.
- **Only the owner can change or delete** saved requests. The server checks a signed owner cookie on every change, so hiding buttons isn’t the only protection. Five wrong passwords from one address lock sign-in for 15 minutes.
- **Messages are private.** Each conversation is tied to a random secret key kept in the client’s browser; only a hash of it is stored. Only that browser and the signed-in owner can read it. Message posting is rate-limited and has a hidden spam trap.
- **No accounts for visitors.** Nothing is logged except timings and errors.
- **Groq** is used because its free tier needs no card and, per Groq, it does not train on API inputs or keep inference data by default.
- **API key server-side only** (`GROQ_API_KEY` environment variable). It is never sent to the browser or committed.
- **Prompt-injection resistant.** The request is wrapped as data, output must match a strict schema, and quote verification means injected text can’t create unquoted “facts”.
- **Built-in examples reuse a stored AI result for 24 hours**, so the visitors and judges who try them don’t use up the free Groq allowance. Only the examples are cached, and only full AI results; nothing a visitor types is stored unless they choose to share it.
- Input limit (8,000 characters) and rate limits per address: 30 analyses and 15 messages per 10 minutes. **The counts are shared by every server instance through Redis**, so they hold on Vercel’s many instances; keys are hashed, so no IP address is stored. If Redis is unreachable, each instance falls back to its own count.
- Output is rendered as text by React, which escapes it.

## Testing

- **72 unit tests** for the analysis engine, vague terms, personal-detail masking (what is hidden and what must be left alone), rate limiting, history titles, evaluation scoring and progress maths (`npm test`).
- **Labelled evaluation** of 12 requests (144 hand labels) in both modes: in live AI mode, 0 quotes not in the request, 87.3% of missing decisions caught and 100% of vague phrases caught, against Round 1 targets of 0, 85% and 90%. Method, weak spots and caveats are in [`eval/README.md`](eval/README.md) (`npm run eval`).
- **16 messaging checks**: a client writes, the owner replies, and the client sees the reply live. Strangers can’t list, read or reply, and spam bots are filtered ([`docs/testing/messages.py`](docs/testing/messages.py)).
- **13 live-progress checks**: a viewer’s page updates on its own when the owner ticks checkpoints or sets a date ([`docs/testing/live_progress.py`](docs/testing/live_progress.py)).
- **31 permission checks** for the shared history (opt-in sharing, viewer vs owner, direct API attempts, cookie flags, login throttling) in [`docs/testing/history_permissions.py`](docs/testing/history_permissions.py).
- **21 multi-server checks**: two servers sharing one Redis count sign-in failures, analyses and messages together; the shared history works across them with personal details hidden; and a server whose Redis is down keeps working and still limits sign-ins ([`docs/testing/shared_limits.py`](docs/testing/shared_limits.py), using a local stand-in for Upstash, [`docs/testing/mock_upstash.py`](docs/testing/mock_upstash.py)). The history, live-progress and messaging suites also pass against that stand-in.
- **5 simulated persona walkthroughs** (phone, desktop, Hinglish, keyboard-only, privacy) run in a real browser: 32/40 checks passed in round 1, and **40/40 after fixes**. See [docs/testing](docs/testing/README.md). The personas are invented and scripted, not real users.
- axe-core accessibility scan: no serious or critical issues.
- **Live check (11 Dec 2026):** three sample requests (English, Hinglish, and an app with a fixed date) were analysed on the deployed site in AI mode with `openai/gpt-oss-120b`, in 2.2–2.4 seconds each, with no quotes dropped. Only three requests, so this is a first reading, not a benchmark.

## Run it locally

```bash
npm install
cp .env.example .env.local     # then paste your Groq key (free at console.groq.com)
npm run dev                    # http://localhost:3000
npm test                       # engine unit tests
```

Without `GROQ_API_KEY` the app still works in rules-only mode.

## Deploy (Vercel)

1. Import this repository in Vercel.
2. **Settings → Environment Variables:** add `GROQ_API_KEY` (free at console.groq.com) and `OWNER_PASSWORD` (any strong password; it signs the owner cookie, so changing it signs the owner out everywhere). Optionally add `OWNER_WHATSAPP` (with country code) and `OWNER_EMAIL` to show direct-contact buttons in the message panel.
3. **Shared storage** (needed for a lasting history, messages, and rate limits shared across server instances): open **vercel.com/marketplace/upstash** → **Install** → **Create New Upstash Account** → **Upstash for Redis** (not Search, Vector or QStash) → keep the suggested region, eviction off, **Free** plan → **Create**. When connecting it to this project, **leave Connection Name empty** so the variables are named `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which the app reads. `UPSTASH_REDIS_REST_URL`/`_TOKEN` also work.
4. **Redeploy** (Deployments → ⋯ → Redeploy). New variables only reach new deployments. After that, every push to `main` redeploys automatically.
5. **Check it:** in a private window, open `/api/requests`. It should show `"storage":"shared"` and `"ownerConfigured":true`.

Without step 3 the site still works, but the history and messages live in server memory and can disappear, and each server instance keeps its own rate-limit counts.

## Project structure

```
src/app/page.tsx              page shell (header, footer)
src/app/api/analyse/route.ts  POST: analyse a request (saves to history only if asked) · GET: is AI configured?
src/app/api/requests/         history list, open, owner edit and delete
src/app/api/owner/            owner sign-in and sign-out
src/app/api/messages/         private client conversations and the owner inbox
src/components/               BriefReadyApp (state), OriginalText (highlights), ReviewTab, OutputTabs,
                              ProgressPanel, ProjectSketch, HistoryModal, MessageWidget
src/lib/decisions.ts          the 12 decisions, tiers and question wording
src/lib/vague.ts              vague-term list (English + Hinglish)
src/lib/privacy.ts            personal-detail masking
src/lib/rules.ts              keyword, budget and date rules
src/lib/llm.ts                Groq call, prompt and JSON schema
src/lib/verify.ts             quote verification, merging, coverage
src/lib/compose.ts            brief, checklist, questions and copy formats
src/lib/sketch.ts             rough project sketch model (confirmed details only)
src/lib/history.ts            history entries and their titles
src/lib/ratelimit.ts          fixed-window rate limiter (Redis or memory)
src/lib/server/               shared history store, messages, owner sign-in, validation, limits
src/lib/*.test.ts             unit tests
docs/testing/                 browser and multi-server test scripts, mocks, results
```

## Changes from the Round 1 plan

| Plan said | What we did | Why |
|---|---|---|
| Anthropic Claude as the AI model | Groq `openai/gpt-oss-120b` | Free tier with no card, no training on API inputs, strict JSON schema support |
| shadcn/ui components | Hand-built Tailwind components | Fewer dependencies and faster to build; accessibility kept (labels, keyboard, contrast) |
| Three improvements built in Round 2 | Quote verification, decision coverage and ranked questions are part of the core | They are how the core avoids assumptions, so they couldn’t wait |
| Contact masking as a “could” | Built and on by default | Cheap to build, big privacy gain |
| No database | Optional shared request history (owner-controlled) | So a team can keep and revisit client requests; sharing is clearly labelled and can be turned off per request |
| — | Rough project sketch from confirmed details | Helps the freelancer and the client picture the project without inventing details |

## Planned for Round 3

1. **Client-reply loop.** Paste the client’s answers; BriefReady resolves Unclear and Missing points from them (with quotes from the reply) and updates the brief.
2. **Project-type checklists.** Separate decision maps and questions for websites, mobile apps and branding/design work.
3. **Hindi and Hinglish support.** Understand mixed-language requests better and write questions in the client’s language.

## Team

| Member | Role |
|---|---|
| Deepankar Anand | Product, research and documentation |
| Juwariyah Anam | Frontend and UX |
| Suhani Koul | AI pipeline and quality |

## AI disclosure

Large parts of this codebase were written with help from an AI coding assistant (Claude, by Anthropic). Commits it helped with carry a `Co-Authored-By: Claude` line. The team directed the work, reviewed the code and is responsible for it. At runtime, the app uses Groq-hosted open-weight models for analysis, as described above. All example requests in the app are invented for demonstration.
