# Script Builder: handoff

Read this file first in any new session. It holds every decision made so far, what has been verified on Graphed, the pipeline design, and what's left to do.

**Goal:** a comprehensive, repeatable, first-principles workflow for ad concepts and video scripts that works for **any product in any niche**. It is for **agency use across many brands** and runs on autopilot as a **deployed Graphed app**.

---

## 1. Decisions (the user's answers, 21 Dec 2026)

| # | Topic | Decision |
|---|---|---|
| 1 | Form | Both: this repo holds the method and knowledge (Claude Code skills and reference files), and a **deployed Graphed app** runs it on autopilot |
| 2 | Users | **Agency, many client brands.** Needs reusable brand profiles: voice, claims we can't make, past winners and losers |
| 3 | Input | **Product URL** plus an optional brief (offer, price, target, known competitors, angles already tried). **The workflow finds competitors itself** |
| 4 | Winner criteria | **Paid:** Meta ads running 30+ days, strong at 60+; weighted up when one brand runs several versions of the same idea (`collation_count`). **Organic:** views at least 5–10× the creator's own median, not raw views. **Order:** competitor ads → nearby niches → organic → other industries that reach the same desire |
| 5 | Formats | UGC talking head, voiceover over B-roll, skit, founder, street interview, us-vs-them, listicle, **AI drama ads, music ads**, plus any other interesting format found in research. Lengths 15/30/60/90s. **Output options:** hand off to Graphed video production, **and/or** download the script as `.txt` |
| 6 | Checkpoints | Three approval gates (1. market diagnosis + research summary; 2. about 10 scored concepts; 3. full scripts) **plus a hands-off autopilot mode** |
| 7 | Deliverables | A **published brief page** (the app's run page, behind the Graphed login) plus **Google Docs** through Graphed's `googledocs` connection |
| 8 | First test product | **https://loman.ai/** |
| 9 | Own ad-account data in the warehouse | **Parked for now.** Note: the warehouse read-only user returned "not ready" when tested |

Doctrine hierarchy (the user's own framing):
1. **Breakthrough Advertising (Schwartz)** is the primary guide. Desire can't be created, only channelled.
2. **Storytelling** (Alderson's plot books) is the backbone of a compelling script.
3. **Cashvertising** (Whitman) is a secondary psychology layer under Schwartz.
4. **Inspiration always starts from competitor ads**, then spreads out to organic content and other niches.

---

## 2. Knowledge base (`knowledge/`)

These are distilled from the books the user uploaded, in our own words. The books themselves are **not** in the repo. A new session that needs to re-read a book must have it uploaded again.

| File | Source | Content |
|---|---|---|
| `knowledge/breakthrough-advertising.md` | Schwartz | Mass desire, a stop-at-first-yes awareness diagnostic (L1–L5), a sophistication classifier that sorts scraped competitor openings into buckets A–E and maps them to stages S1–S5, a **5×5 awareness × sophistication opening matrix** mapped to the spoken, visual and on-screen-text parts of the first 1–3s, the 7 body-copy techniques, a 25-field diagnostic worksheet, a **32-item script QA** (9 critical items; pass mark 26/32 with every critical item passing), failure modes. Parts marked *(added)* are ours, not Schwartz's: platform mechanics, the scraping method, compliance |
| `knowledge/story-structure.md` | Alderson: *The Plot Whisperer* and *Blockbuster Plots* | The 3 plotlines, energetic markers, the above/below-line tension rule, scene craft, **beat maps for 15/30/60/90s, a 150s micro-drama and a 4-episode serial**, retention rules, the Schwartz × story merged template, 12 ad archetypes, a 26-item Story QA checklist |
| `knowledge/cashvertising.md` | Whitman | Life-Force 8 plus learned wants (each laddered to Schwartz), the 17 principles, print techniques translated for video, a device → when → beat table, a 22-item Psychology QA scored 0–2 with gate items |
| `knowledge/story-prompts.md` | Alderson: *Book of Writing Prompts* | A fill-in ideation prompt bank (`{product}`, `{customer}`, `{desire}`…) organized by plot phase and awareness level, plus AI drama and music-ad variants |

Choices the story file made that the user should confirm:
- The beginning shrinks to about 10–15% of runtime.
- The crisis comes at about 55–75%.
- The 4-episode serial split is our own extension; Alderson doesn't cover serials.

---

## 3. Graphed: what's verified

- **Account:** `act_01m6emm99qtsc7szhsmn0tpda3` ("Charles's Account").
- **How Claude reaches it:** through the Graphed MCP. Its `mcp__Graphed__run` tool gives a sandbox where `graphed` is already signed in, and Claude runs every CLI command there. This container has no CLI of its own. `.claude/settings.json` auto-allows `mcp__Graphed`.
- **How the deployed app reaches it:** with `@graphed-inc/sdk`. `new Graphed()` gets credentials injected, so nothing prompts for approval. `client.tools.run(ref, body)` calls tools. LLM calls go through the OpenRouter proxy, an OpenAI-compatible endpoint at `client.openRouter.baseUrl()` with `apiKey: client.token`. The model the existing studio uses there is `anthropic/claude-opus-5.5`.
- **App shape:** `graphed.yaml` declares services, jobs (cron), `release` (migrations) and `databases` (Postgres via `DATABASE_URL`). Services are private behind the Graphed login by default. Deploy with `graphed deploy --dry-run` and then `graphed deploy`. Docs: `graphed docs agents|manifest|sdk|tools|storage`.
- **Connections catalog** includes `googledocs`, `googledrive`, `googlesheets`, `notion` and `slack`. None is connected yet: run `graphed connect googledocs` and sign in. Tools then run with `--connection`.

### Existing projects on the account (reuse their patterns)

- **`eveoy-script-studio`** is the closest relative: a guided script generator for one brand (Eveoy).
  - Stack: an npm workspace with `packages/engine` (knowledge pack, steps and prompts, rule checker, CLI), `packages/core` (Kysely + Postgres runs/scripts, a background step runner, Graphed OpenRouter) and `packages/dashboard` (Next.js 14, shadcn-style UI).
  - Deploy setup: a Dockerfile on node:24-slim, `release: npm run db:migrate`, one private `dashboard` service.
  - Features worth copying: a judge score out of 40, a feedback box with revise-with-note, an angle refresh from Reddit with **verbatim quotes checked against their source in code**, a cost cap per step (`RUN_CAP_USD`), a team page.
  - Recorded cost: about $1.17 per full run on Opus 5.5.
  - Clone it in the Graphed sandbox with `graphed clone eveoy-script-studio`.
- **`moze-ugc-studio`** ("Multi-cut UGC Studio") is video production with a worker and lease pattern (`worker.ts`, `0002_lease.ts`), brands, and plan/craft/edit steps. It's a candidate target for the **video handoff**.
- **`client-ads-dashboard`** and **`concept-to-video`** have not been inspected yet.
- **Graphed video style skills** available to Claude are a second handoff target: `human-ugc`, `street-interview`, `fruit-kitchen`, `storybook-clay`, `crochet-cozy`, `retro-rpg` and others.

### Tool refs tested (all work; 1 credit = 1 cent)

| Purpose | Ref | Notes |
|---|---|---|
| Fetch a website's text | `exa:contents` | body `{"urls":[...]}`; the text is in `.results[].text` |
| Find a brand's Meta page | `scrapecreators:v1/facebook/adLibrary/search/companies` | `{"query":"Loman AI"}` returns `searchResults[]` with `page_id`, `name`, `ig_username`, `likes`. Pick by name or IG handle |
| A brand's Meta ads | `scrapecreators:v1/facebook/adLibrary/company/ads` | `{"pageId":"…","status":"ACTIVE"}` returns `.results[]`; page with `cursor` |
| Meta ads by keyword (finds competitors) | `scrapecreators:v1/facebook/adLibrary/search/ads` | `{"query":"…","status":"ACTIVE","country":"US"}` returns `.searchResults[]` (30 per page) and `cursor`. Group by `page_name` to discover competitors |
| Transcript of a Meta video ad | `scrapecreators:v1/facebook/adLibrary/ad/transcript` | `{"id":"<ad_archive_id>"}` returns `transcript` and `duration_seconds` |
| TikTok ad library | `scrapecreators:v1/tiktok/ad-library/search` | `{"query":…}` or `advertiser_name`; returns `first_shown_date` / `last_shown_date` (ms). **Keyword search was noisy** (irrelevant results); prefer `advertiser_name` |
| Also available, not yet tested | `tiktok.search.keyword`, `tiktok.transcript`, `tiktok.comments`, `youtube.search`, `youtube.shorts.trending`, `youtube.video.transcript`, `youtube.video.comments`, `instagram.search.reels`, `instagram.transcript`, `facebook.post.transcript`, `reddit.search`, `reddit.post.comments`, `business.reviews`, `amazon.shop`, `tiktok.shop.product.reviews`, `organization.competitors` (leadmagic), `web.search` (serper/exa), `keywords.trends`, `transcription` (graphed) | Run `graphed tools catalog detail <ref> --account <id>` before using any of these |

**Meta ad fields that matter.** Per ad: `ad_archive_id`, `page_name`, `page_id`, `start_date` and `end_date` (unix seconds; for active ads `end_date` ≈ today), `start_date_string`, `is_active`, `collation_count` (number of variants), `publisher_platform[]`, `snapshot.display_format` (VIDEO/IMAGE/DCO), `snapshot.body.text`, `snapshot.title`, `snapshot.cta_text`, `snapshot.link_url`, `snapshot.videos[].video_hd_url`, `snapshot.cards[]` (DCO/carousel), `url`.

**Days running** = `(end_date - start_date) / 86400`.

### Loman.ai research so far (test product)

- **Product:** a 24/7 AI phone agent for restaurants. It takes pickup and delivery orders and payments, books reservations, answers menu and allergen questions, and syncs to the POS (Square, Toast, SpotOn, Clover).
  - 55 languages; handles unlimited simultaneous calls.
  - Setup in under 24 hours, white-glove.
  - Claims: "restaurants miss up to 30% of calls at peak", "each call is a $25–50 ticket", "+23% phone revenue".
  - Testimonial: Crust Pizza, "paid for itself in 10 days".
  - Site demo: "pick a cuisine and talk to our AI".
- **Loman's Meta page:** `page_id 217010564836651` (`useloman`, IG `loman.ai`).
  - About 30+ active video ads, almost all launched Nov–Dec 2026. Only one has run since 29 Sep: ad `1624320322514790`, 74s, a pizza-shop owner demoing a live AI order call. That one is the long-runner.
  - Their hook patterns: "I wish I had known about this tool years ago", "POV: every call your restaurant gets during the rush", "I turned off my restaurant's phone line last month", "This restaurant did $80k in phone orders in one month", "A pizza shop in Ohio got 102 hours back", "If you've never calculated what phone calls cost you", "1-star reviews because no one answers".
- **Competitors found via keyword ad search:** **Slang AI**, **Hostie** (many DCO variants), **VoiceBit**, Kutlerri.ai, Dwalio.

---

## 4. Pipeline design (now built: see section 5)

Each stage writes structured JSON to Postgres. Every claim keeps its **source id** (ad id, video URL, thread URL), and quotes are checked word for word against their source in code (the eveoy pattern).

0. **Intake.** Product URL → `exa:contents` (home page and key pages) → a **product dossier**: features → performance claims, proof, offer and price, ICP guesses, claims we can't make. Merged with the brand profile, if one exists.
1. **Competitor discovery.**
   - The LLM proposes category keywords and problem/desire phrases.
   - Meta `search/ads` (ACTIVE, by country) grouped by `page_name` → a ranked list of advertisers.
   - Add `search/companies`, `organization.competitors` and `web.search`.
   - Dedupe. Keep the top N, default 5–8, plus any the user named.
2. **Competitor ad mining** (always first).
   - Pull `company/ads` per competitor, including the product's own ads.
   - Compute `days_running` and `collation_count`.
   - **Winners:** ≥30 days. **Strong:** ≥60 days. Weight up for many variants.
   - Transcribe every winning video. Also check TikTok's ad library by advertiser.
3. **Adjacent and organic inspiration.**
   - Search TikTok, YouTube Shorts, IG Reels and FB on desire/problem terms, not brand terms.
   - **Outlier score** = views ÷ the creator's median views over recent posts. Keep ≥5×.
   - Transcribe the outliers.
   - Then other industries with the same mass desire.
4. **Voice of customer.** Reddit search and comments, video comments on winning ads and outliers, and reviews (Google/G2/Amazon/TikTok Shop as relevant). Store verbatim quotes, checked against their source.
5. **Schwartz diagnosis → CHECKPOINT 1.**
   - Mass desire (urgency, staying power, scope).
   - Awareness-level mix.
   - **Sophistication stage**, inferred from competitor claims: are they making direct claims, enlarged claims, mechanisms, or identification?
   - Mechanism opportunity, LF8 roots, top objections.
   - A research summary with evidence links.
6. **Winner teardown → pattern library.** Break each winning ad into hook (spoken, visual, on-screen text), awareness level, sophistication tactic, Schwartz techniques, story beat map, format, length and CTA. Save to a **cross-brand pattern library** (per niche and per format) that grows with every run.
7. **Concepts → CHECKPOINT 2.**
   - About 10 concepts spread across formats (UGC, VO+B-roll, skit, founder, street interview, us-vs-them, listicle, AI drama, music ad, plus new formats spotted in research).
   - Each concept carries: angle, the desire it channels, target awareness, sophistication strategy, story archetype, mechanism, the inspiration it draws on (source ids), and 3 hook options.
   - A judge scores each concept against a rubric built from the three QA checklists.
8. **Scripts.** For each chosen concept and length:
   - A beat-by-beat script: time, VO/dialogue, on-screen text, visual/shot, SFX/music, and the beat's ▲/▼ tension tag.
   - 3–5 hook variants.
   - AI drama gets an episode structure; music ads get lyrics plus a beat map.
9. **QA + revise → CHECKPOINT 3.** Score against the Schwartz QA, Story QA and Psychology QA (gate items fail a script outright). Revise automatically below the threshold, with a maximum of 2 loops. Feedback notes trigger revise-with-note.
10. **Delivery.**
    - The run page in the app is the published brief.
    - Google Doc through the `googledocs` connection.
    - `.txt` download per script and per run.
    - **Video handoff:** map format → Graphed video style (UGC → `human-ugc`, street interview → `street-interview`, claymation parable → `storybook-clay`, lullaby/music → `crochet-cozy`, …) or → `moze-ugc-studio`. Write the plan/brief JSON that style expects. **Find out each target's input format before building this.**

**Autopilot.**
- A `worker` cron job claims queued runs with a lease (the moze pattern).
- Each run has a mode: `guided` (pauses at the 3 checkpoints) or `autopilot` (auto-picks the top-scored items at each gate).
- An optional schedule per brand (e.g. weekly) re-mines competitor ads, flags new long-runners and proposes fresh concepts.
- A cost cap per run.

**Data model (draft):** `brands`, `products`, `runs` (mode, status, stage, checkpoint, cost), `competitors`, `ads` (source, days_running, transcript), `organic_posts`, `voc_quotes`, `diagnoses`, `patterns` (cross-brand library), `concepts`, `scripts` (versions, scores, notes), `deliveries`.

---

## 5. The app: built and deployed (status 22 Dec 2026)

**Where the code lives:** in two places.
- The Graphed project **`script-builder`**. Its git remote is `https://graphed.code.storage/act_01m6emm99qtsc7szhsmn0tpda3/script-builder.git`, and every deploy pushes to it.
- A copy in this repo under **`app/`**, transferred through Graphed storage now that `api.graphed.com` is allowed. Refresh the copy after app changes.

How to work on it:
- In the Graphed MCP sandbox, run `graphed clone script-builder sbc --account act_01m6emm99qtsc7szhsmn0tpda3`.
- **Commit and push after every change.** The sandbox wipes its files after 15 idle minutes.
- For the type-check, `next build` and `graphed deploy`, use a larger paid sandbox (`cpu 4, memory 8`).
- `app/knowledge/` is the copy embedded in the app. The root `knowledge/` is kept identical to it.

**Live dashboard:** `https://svc-d6n9k81pyrv7t4qy.graphed.cloud`. It is private behind the Graphed login, for members of the account.

**Stack:** this is a Graphed `base` scaffold.
- An npm workspace with three packages:
  - `packages/core`: Kysely + Postgres. Domain logic sits in `research/`, `creative/` and `delivery/`.
  - `packages/jobs`: the `worker` cron job, which runs every 5 minutes with a lease.
  - `packages/dashboard`: Next.js with shadcn.
- The knowledge files are embedded at build time.
- LLM calls go through the Graphed OpenRouter proxy to `anthropic/claude-opus-5.5`, with a faster model for cheap calls.
- Cost cap: $8 per run (`caps.usdCap`).

**Stages:**
`intake → competitors → ads → organic → voc → teardown → diagnosis [cp1] → concepts [cp2] → scripts [cp3] → deliver`.
- Each stage is resumable.
- In `guided` mode the run stops at cp1, cp2 and cp3. In `autopilot` mode it approves them itself.

**Delivery (stage 10):**
- The client brief at `/runs/<id>/brief`, also downloadable as `.md`.
- A Google Doc of the brief, created through the account's `googledocs` connection (already connected; tool `googledocs:GOOGLEDOCS_CREATE_DOCUMENT_MARKDOWN`).
- One **production handoff package** per script. An LLM matches each script to a locked Graphed video style (`human-ugc`, `street-interview`, `fruit-kitchen`, `storybook-clay`, `crochet-cozy`, `retro-rpg`, or `custom`). Each package includes a ready-to-paste Claude Code command.
- A `.txt` per script.
- **Live-demo rule:** concepts whose format needs the real product on camera (demo, live call, screen recording, tutorial, walkthrough, unboxing) never go to a generated style. They get a `live-shoot` crew brief with a shot list that marks every product moment as a real recording.
- Fruit Kitchen is only used for food businesses; this is checked against the brand's category.
- The run page has a **Rebuild handoffs** button, which redoes the packages without making a new Google Doc.

**Brands** (`/brands`):
- A profile per brand: voice, claims we can't make, words it never says, past winners and losers, notes. Every run reads it.
- An autopilot **schedule** per brand: off, weekly, every 2 weeks or monthly, in autopilot or guided mode. The `worker` job queues due runs.
- A "start a run now" button.

**First Loman run** (`2612211602xi5p`, guided): **done and delivered.**
- Research to scripts cost $6.47 (LLM $6.26, tools 20 credits).
- Output:
  - 14 competitors, 172 ads, 138 organic posts and 85 verified quotes.
  - 14 patterns and 10 concepts.
  - 3 scripts: 2 passed QA and 1 was below the bar after 3 versions.
- Checkpoint 3 was approved from the command line (`cli`, 22 Dec 10:20 UTC).
- The worker then ran `deliver` in 16s for $0.02. Outputs:
  - the brief;
  - 3 handoffs, after a rebuild under the live-demo rule: 1 `fruit-kitchen`, 1 `human-ugc`, 1 `live-shoot` ("Try to Break It");
  - Google Doc https://docs.google.com/document/d/1XOZV4BWGiq99uU9vvYrXwxDEPHZl4V9-d7Xaxgjw0ZU/edit
- An earlier direct test of delivery left a second copy of the doc in Drive (`1X6RHAAR2DdLCP6GGlmel4cboIzU4pRYaadfrkKvK854`). It can be deleted.

**Known platform issues:**
- `scrapecreators:v1/reddit/search` sometimes fails with "Could not preserve Reddit search post body". Short queries work.
- The TikTok ad-library keyword search is noisy.

## 6. Next steps

1. The user reviews the Loman brief, Google Doc and handoff packages. Optionally build one video from a handoff package with its style skill.
2. Run Loman once in **autopilot** end to end (Brands → Loman → "Save and start a run now") and compare it with the guided run.
3. Review the four knowledge files and the story-timing choices in section 2 with the user.
4. Optional: open a ticket about the Reddit search failure (`graphed tickets open`). Mirror the app code to GitHub if `api.graphed.com` is ever allowed from this container.
5. Optional: a repo-side Claude Code skill that drives the deployed app.

## 7. Resuming in a new session

Open a new session on this repo (branch `claude/lucid-noether-l6de96`) and say:

> Read HANDOFF.md, clone the `script-builder` Graphed project in the Graphed sandbox, and continue from "Next steps".
