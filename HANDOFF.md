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
| 10 | Where the app code lives | **The Graphed project's git** (`graphed.code.storage/act_01m6emm99qtsc7szhsmn0tpda3/script-builder.git`, branch `main`) is the source of truth and the deploy source. Build and test in the Graphed sandbox (`mcp__Graphed__run`, sandbox `script-builder`), **commit and push to the Graphed remote often** (named `graphed` after `graphed init`, `origin` after `graphed clone`) (sandbox files are wiped after 15 idle minutes). Mirror the app into this repo's `app/` folder at milestones. This repo keeps `knowledge/`, HANDOFF.md and the Claude Code skill |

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
| `knowledge/breakthrough-advertising.md` | Schwartz | Mass desire, a stop-at-first-yes awareness diagnostic (L1–L5), a sophistication classifier that sorts scraped competitor openings into buckets A–E and maps them to stages S1–S5, a **5×5 awareness × sophistication opening matrix** mapped to the spoken, visual and on-screen-text parts of the first 1–3s, the 7 body-copy techniques, a 25-field diagnostic worksheet, a **32-item script QA** (8 critical items; pass mark 26/32 with every critical item passing), failure modes. Parts marked *(added)* are ours, not Schwartz's: platform mechanics, the scraping method, compliance |
| `knowledge/story-structure.md` | Alderson: *The Plot Whisperer* and *Blockbuster Plots* | The 3 plotlines, energetic markers, the above/below-line tension rule, scene craft, **beat maps for 15/30/60/90s, a 150s micro-drama and a 4-episode serial**, retention rules, the Schwartz × story merged template, 12 ad archetypes, a 26-item Story QA checklist |
| `knowledge/cashvertising.md` | Whitman | Life-Force 8 plus learned wants (each laddered to Schwartz), the 17 principles, print techniques translated for video, a device → when → beat table, a 22-item Psychology QA scored 0–2 with gate items |
| `knowledge/story-prompts.md` | Alderson: *Book of Writing Prompts* | A fill-in ideation prompt bank (`{product}`, `{customer}`, `{desire}`…) organized by plot phase and awareness level, plus AI drama and music-ad variants |

**Knowledge-base decisions (reviewed with the user, 21 Dec 2026):**
- **Opening share:** the beat maps stay as written. The rule now reads "about 13–23% of runtime by length" (13% at 15s, 23% at 30s, 17% at 60–90s), longer for unaware audiences.
- **Crisis:** about 55–75% of runtime for 30s and longer. The 30s crisis moved to 16–19s. A 15s ad is a single wave with a fused peak at about 40–60%, so Story QA item 9 doesn't apply to it.
- **Serials:** 3–5 episodes, chosen by the concept. 4 is the reference split; 3- and 5-episode variants are in `story-structure.md` §3.7. (Serials are our own extension; Alderson doesn't cover them.)
- **Protagonist:** written as "they" in the knowledge files. Casting is decided per concept from the audience research.
- **One source of timings:** `story-structure.md` §3. `story-prompts.md` points to it instead of keeping its own table.
- **Tension rule:** ≥75% of runtime ▲. No ▼ beat longer than about 2s except the post-crisis breath and the closing resolution + CTA.
- **Items that don't apply count as passes:** Schwartz QA 5 and 10; Story QA 9, 23 and 26.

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
- **eveoy internals (read 21 Dec 2026, Graphed CLI 0.0.30)**, what to reuse:
  - `graphed.yaml`: `databases.primary` (env `DATABASE_URL`), `release: npm run db:migrate` (timeout 600, retries 1), one `dashboard` service (`node packages/dashboard/.next/standalone/packages/dashboard/server.js`, port 3000, healthcheck `/api/health`). Scaffold `base` 0.1.0.
  - `packages/engine` has no dependencies and runs on Node 24 native TypeScript (`node src/cli.ts`). Knowledge files are bundled into `src/embedded.ts` by `tools/embed.ts` (run on build), so nothing reads files at runtime. **We embed `knowledge/*.md` the same way.**
  - `engine/src/llm.ts`: one `chatJSON(system, user, usage, label)` against an OpenAI-compatible `/chat/completions` with `response_format: json_object`, 3 retries (5xx/429), a 240s timeout, and usage→USD from per-1M prices. The cost cap is per step: `usage.base` is set at step start.
  - `core/src/setup.ts`: `new Graphed()`; if `isConfigured()`, use `g.openRouter.baseUrl()` and `g.token` as the key. Model `anthropic/claude-opus-5.5`, priced $4 in / $20 out per 1M tokens.
  - Tools from app code: `g.tools.run(ref, body, { timeoutSeconds: 120 })`. A Reddit call cost about $0.0022.
  - **Verbatim quote check** (`engine/src/research.ts`): normalize both sides (lowercase, curly→straight quotes, strip punctuation except `$%'`, collapse spaces), require a substring match, require ≥5 words, dedupe. Unmatched quotes are dropped.
  - **Judge loop** (`engine/src/steps.ts`): 8 criteria × 5 = /40. Repair once if any score is <4 or the length is off, plus a trim pass if still long. Keep the best candidate (highest total, then highest floor, then shortest).
  - **Revise-with-note:** the note becomes a checklist of testable items → rewrite → a strict per-item check → one fix pass for misses → re-judge. The previous version goes to `history`.
  - **Deterministic checker** (`engine/src/checker.ts`): client rules in code (never-say words, an allowlist of numbers, brand not spoken, no em dashes or exclamation marks, one-breath lines, length at 2.9 words/s plus a 2.9s end card). For us this becomes **per-brand rules from the brand profile**.
  - `core`: Kysely 0.27 + pg + zod. `config.ts` `envSlice(zodSchema)` (never read `process.env` directly). `db/index.ts` `getDb()`/`destroyDb()`. Numbered TS migrations (`0001_init.ts`…) via Kysely `Migrator`. Tables: `runs` (state jsonb, usage, step, status, error), `scripts`, `feedback` (note plus a snapshot of lines and scores), `refreshes`, `research_quotes`, `angles` (proposed/approved/rejected).
  - **Gaps to fill:** eveoy runs each step fire-and-forget inside the Next.js process (`studio.ts` `work()`), so there's no worker and no lease. It covers one brand with a hand-built pack. We need brands and products tables, a `jobs` package with a lease-based worker (the moze pattern), and the multi-stage research pipeline.
  - House conventions (`AGENTS.md`): shadcn/ui only; a `packages/jobs` entrypoint per cron job (`npm run job:<name>`); non-idempotent jobs get `retries: 0`; secrets via `graphed secrets set`.
- **Where code lives (decided, see decision 10):** the Graphed sandbox can't read this private GitHub repo (no GitHub credentials), and the Claude Code container can't reach `graphed.code.storage` (blocked by the network allowlist, and it has no Graphed git credentials). A deploy runs from a Graphed project's own git.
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

**Meta ad fields that matter.** Per ad: `ad_archive_id`, `page_name`, `page_id`, `start_date` and `end_date` (unix seconds; for active ads `end_date` ≈ today), `start_date_string`, `is_active`, `collation_count` (number of variants), `publisher_platform[]`, `snapshot.display_format` (VIDEO/IMAGE/DCO), `snapshot.body.text`, `snapshot.title`, `snapshot.cta_text`, `snapshot.link_url`, `snapshot.videos[].video_hd_url`, `snapshot.cards[]` (DCO/carousel), `url`.

### More tool refs, tested 21 Dec 2026 (step 3: one live call each on Loman-related queries)

Body fields: **required** first, then useful optional ones. "Returns" names the array to read and the fields the pipeline needs. ScrapeCreators calls cost 0.2162 credits each unless noted. Every response also carries `success`, `credits_charged` and `credits_remaining`.

| Purpose | Ref | Body | Returns / notes |
|---|---|---|---|
| TikTok video search (organic) | `scrapecreators:v1/tiktok/search/keyword` | **`query`**; `region`, `sort_by`, `date_posted`, `cursor`, `trim` | `.search_item_list[]` (30 per page) with `url`, `desc`, `create_time`, `author.unique_id`, `statistics.play_count/digg_count/comment_count/share_count`, `video.duration`. About 1 MB per page even with `trim:true`, so keep only the fields above. "restaurant phone orders" surfaced competitor accounts too (trybytesai, cherryvoicehq, owner_dot_com, heyethan.ai, restaunax) |
| TikTok creator feed (median for outlier score) | `scrapecreators:v3/tiktok/profile/videos` | **`handle`**; `sort_by`, `max_cursor`, `trim` | `.aweme_list[].statistics.play_count`, plus `has_more`/`max_cursor` for paging. Returned 9 videos on page 1, so page once more to get about 20 for a stable median |
| TikTok transcript | `scrapecreators:v1/tiktok/video/transcript` | **`url`**; `language`, `use_ai_as_fallback` | `.transcript` as WEBVTT text (strip the timestamps) |
| TikTok comments | `scrapecreators:v1/tiktok/video/comments` | **`url`**; `cursor`, `trim` | `.comments[].text`, `digg_count`, `create_time`; `has_more`/`cursor` |
| YouTube search | `scrapecreators:v1/youtube/search` | **`query`**; `type`, `uploadDate`, `sortBy`, `duration`, `region`, `continuationToken` | Separate arrays: `.videos[]`, `.shorts[]`, `.channels[]`… Videos carry `url`, `title`, `channel.handle`, `viewCountInt`, `lengthSeconds`. Shorts items came back without channel or views, so fetch those per video |
| YouTube Shorts trending | `scrapecreators:v1/youtube/shorts/trending` | none | `.shorts[]` (21 returned) with `viewCountInt`, `likeCountInt`, `commentCountInt`, `durationMs`, `channel`, `publishDate`, `captionTracks`. A general feed, not niche-specific: use it only for format inspiration |
| YouTube channel Shorts (median) | `scrapecreators:v1/youtube/channel/shorts` | `handle` or `channelId`; `sort`, `continuationToken` | `.shorts[]` (48 per page) with `viewCountInt`. Loman's channel: median about 400 views, with one at 23.6k (an outlier, worth transcribing) |
| YouTube transcript | `scrapecreators:v1/youtube/video/transcript` | **`url`**; `language` | `.transcript_only_text` (clean text) plus timed `.transcript` |
| YouTube comments | `scrapecreators:v1/youtube/video/comments` | **`url`**; `order`, `continuationToken` | `.comments[]`. **It returned an empty list** for Loman's video (comments are probably off), so treat empty as normal |
| Instagram Reels search | `scrapecreators:v2/instagram/reels/search` | **`query`**; `date_posted`, `page` | `.reels[]` (10 per page; Google-indexed) with `url`, `shortcode`, `video_view_count`, `like_count`, `comment_count`, `owner.username`, `video_duration`, `taken_at`, `is_paid_partnership` |
| Instagram creator Reels (median) | `scrapecreators:v1/instagram/user/reels` | `handle` or `user_id`; `max_id`, `trim` | `.items[]` (12 per page) with `play_count` (under `.media` or at top level, so read both); `max_id` for paging |
| Instagram transcript | `scrapecreators:v2/instagram/media/transcript` | **`url`** | `.transcripts[].text`, `duration_seconds` |
| Facebook page Reels | `scrapecreators:v1/facebook/profile/reels` | **`url`** (page URL) | `.reels[]` with `url`, `view_count`, `play_time_in_ms`, `feedback_id`, `video_url`, `description` |
| Facebook post transcript | `scrapecreators:v1/facebook/post/transcript` | **`url`** | `.transcript` text. Worked on a Loman reel (a customer testimonial: "Loman is Ally… she never calls off") |
| Facebook post comments | `scrapecreators:v1/facebook/post/comments` | `url` or `feedback_id`; `cursor` | `.comments[]`, `has_next_page`. Empty for that reel (charged 0) |
| Meta single ad | `scrapecreators:v1/facebook/adLibrary/ad` | **`id`** | **camelCase**, unlike `company/ads`: `startDate`, `endDate`, `collationCount`, `snapshot.videos[].video_sd_url/video_hd_url`. Ad `1624320322514790` = 83 days running |
| Reddit search | `scrapecreators:v1/reddit/search` | **`query`**; `sort`, `timeframe`, `filter`, `after`, `trim` | `.posts[]` (25 per page) with `url`, `title`, `selftext`, `subreddit`, `num_comments`, `score`, `created_utc`; `after` for paging. Hits included r/restaurant "Do restaurants really miss 25%+ of their calls?" and "How do you handle missed calls?" |
| Reddit comments | `scrapecreators:v1/reddit/post/comments` | **`url`**; `cursor`, `trim` | `.post`, `.comments[]` with `body`, `score`, `author`, `replies` (nested), `url`; `.more` for the rest |
| Google Maps places | `serper:maps` | **`q`**; `gl`, `hl`, `ll`, `page` | `.places[]` (20) with `title`, `placeId`, `cid`, `rating`, `ratingCount`, `website`, `phoneNumber`. 0.115 credits |
| Google reviews | `serper:reviews` | `placeId` (or `cid`/`fid`) | `.reviews[]` (20 per page) with `snippet`, `rating`, `date`, `isoDate`, `likes`, `link`; `nextPageToken`. 0.115 credits. **Use case:** reviews of the ICP's own businesses (pizza shops) mentioning the phone are the end customer's voice ("Asked the lady on the phone for thin crust and they gave me deep dish") |
| Google search | `serper:search` | **`q`**; `num`, `gl`, `hl`, `page`, `tbs` | `.organic[]` with `title`, `link`, `snippet`, `date`, `rating`. 0.115 credits. "Loman AI reviews" found G2, SourceForge, FeaturedCustomers and comparison blogs, which are inputs for review and objection mining |
| Neural web search | `exa:search` | **`query`**; `numResults`, `type`, `category` | `.results[]` with `title`, `url` (no page text; follow with `exa:contents`). 0.805 credits. **Best competitor finder so far**: one query returned Palona, DirectOrders, Genaiva, Inferline, VoiceBit, Incept AI (via Toast), Muncho, Phongo and Flipdish |
| Company competitors | `leadmagic:companies.competitors-search` | `companyDomain` / `companyName` / `companyUrl` | `.competitors[]` with `name`, `domain`, `shortDescription`, `employeesCount`. **5 credits and weak**: mostly 1-person startups (Malux, Callbite, Voiceplug, Heysue, Bytes AI). Use it only as a supplement |
| Google Trends | `dataforseo:google_trends.explore.live` | `keywords` (≤5), `locationCode` (2840 = US), `languageCode` | `.tasks[0].result[0].items[0].data[]` (weekly `values[]` per keyword, 0–100) plus `averages`. 1.265 credits. Useful for the desire-trend field (rising / stable / fading) |
| Whisper transcription (fallback) | `graphed:transcription` | **`url`** (any HTTPS media URL, e.g. a Meta `video_sd_url`); `language` | `.segments[]` (timed, with speaker labels), `language`, `duration_seconds`. **0.14375 credits per second**: Loman's 75s ad cost 10.76 credits. Use it only when `ad/transcript` fails |
| TikTok Shop reviews | `scrapecreators:v1/tiktok/shop/product/reviews` | `url` or `product_id`; `region`, `page` | **Not live-tested.** `tiktok/shop/search` for "pizza cutter" returned 0 products, and it isn't relevant to Loman. Test it on the first DTC brand |
| Amazon | `scrapecreators:v1/amazon/shop` | **`url`** | **Not useful for VOC:** it scrapes a *creator's* Amazon storefront, not product reviews. Amazon reviews need another source (an Apify actor); find one when a brand needs it |

**Not yet used, worth knowing:** `tiktok.search.top`/`hashtag`, `tiktok.video` (one video's stats; can include a transcript), `youtube.video` (per-Short stats), `instagram.comments`, `web.contents`/`exa:contents`, `exa:findSimilar` (pages similar to a competitor's site), `keywords.volume` and `keywords.for_keywords` (Google Ads), and `creator.posts`/`creator.discover` (Influencers Club). Check each with `graphed tools catalog detail <ref> --account <id>` first.

**Running many calls at once:** the free sandbox (0.5 vCPU, 0.5 GB) hangs when 13 `graphed tools run` processes run in parallel. Run 3 at a time (`xargs -P 3`). Tool runs are stored server-side, so after a sandbox dies, `graphed --format json tools runs` and `graphed tools get <trn_id> --out f.json` recover results without paying again. Step 3 cost about 22 credits (≈ $0.22), half of it the one Whisper transcription.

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
- **More competitors found in step 3:** via `exa:search`: Palona, DirectOrders, Genaiva, Inferline, Incept AI, Muncho, Phongo, Flipdish. Posting organically on TikTok: Bytes AI (`trybytesai`), Cherry Voice, Owner.com (`owner_dot_com`, 24k views on an "answer every phone call" video), Hey Ethan, Restaunax.
- **Voice of customer seen in step 3:** Reddit r/restaurant threads on missed calls (58 and 25 comments). Loman's own transcripts give its numbers ("every missed call costs you about $35… $127,000 a year") and a testimonial ("Loman is Ally… she never calls off"). Google reviews of pizza shops show the end customer's phone experience.

---

## 4. Pipeline design (to build)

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

## 4b. The app as built (stages 0–4, 21 Dec 2026)

Code: the Graphed project `script-builder` (Graphed git `main`, mirrored in this repo's `app/`; see `app/MIRROR.md`). Nothing is deployed yet.

**How to run it (Graphed sandbox).**
```bash
graphed clone script-builder --account act_01m6emm99qtsc7szhsmn0tpda3 && cd script-builder   # remote is "origin"
apt-get install -y postgresql && service postgresql start                                    # local DB for dev
su postgres -c "psql -c \"ALTER USER postgres PASSWORD 'postgres'\" && createdb app"
cp .env.example .env && npm install && npm run db:migrate
graphed dev run --account act_01m6emm99qtsc7szhsmn0tpda3 --project script-builder -- \
  npm run research -- --url https://loman.ai/ --brand "Loman AI" --brief '{"competitors":["Slang AI","Hostie","VoiceBit"]}'
# resume or redo stages: npm run research -- --run <id> --only competitors,ads ; report: --report <id>
```
`graphed dev run` injects the Graphed token, so tools and the LLM proxy work before deploy. The free sandbox (0.5 vCPU) is slow while a run is going: poll with short commands and run long ones with `nohup … &`.

**Layout** (`packages/core/src/`):
- `llm.ts`: `chatJSON` through Graphed's OpenRouter proxy. Two tiers: `smart` = `LLM_MODEL` (default `anthropic/claude-opus-5.5`) for the dossier and competitor picks; `fast` = `LLM_MODEL_FAST` (default `anthropic/claude-sonnet-5.5`) for queries, triage and quote extraction. A `Meter` tracks LLM USD plus tool credits, against a per-run cap (`usdCap`, default $8).
- `graphed.ts`: `tool()` / `tryTool()` wrap `g.tools.run` with a credit estimate per call, one retry on network errors, and failure logging. `pool()` limits concurrency to 3.
- `research/`: `intake.ts` (stage 0), `competitors.ts` (1), `ads.ts` (2), `organic.ts` (3), `voc.ts` (4), `util.ts` (parsers, the verbatim check, name matching, ad scoring), `report.ts` (markdown report), `ctx.ts` (`DEFAULT_CAPS`, stage context, logger).
- `pipeline.ts`: `createRun`, `claimRun` (lease, `FOR UPDATE SKIP LOCKED`, 15 min), `runResearch` (skips finished stages, cleans and re-runs the rest; ends with status `paused` at stage `diagnosis` until stage 5 exists).
- Schema (`migrations/0001_init.ts`): `brands` (profile jsonb: voice, cant_claim, never_say, winners, losers, notes, optional `meta_page_id` to pin the brand's page), `runs`, `run_log`, `competitors`, `ads`, `organic_posts`, `voc_quotes`.
- `packages/jobs`: `research.ts` (CLI), `worker.ts` (cron `*/5`, claims one run, `retries: 0`). The dashboard home page lists runs.

**What each stage does.**
0. Serper `site:` search finds up to 5 key pages; `exa:contents` reads them; the model writes the dossier. Claims are kept only if their quote is word for word on the page they cite.
1. Meta keyword ad search (grouped by advertiser) + `exa:search` + brief-named competitors → the model picks direct and adjacent competitors → each mined one's Meta page is resolved. Strict matching: an Instagram handle equal to the domain, or an exact name.
2. Active Meta ads per brand (2 pages) → days running, variants (`max(collation_count, same-copy group)`), tier (30d winner / 60d strong), score `min(days,180) × (1 + 0.35·log2 variants)`. **Domain guard:** if a page's ads never link to the competitor's domain, the page is rejected. Top winning video ads are transcribed (one per idea, 4 per brand, 24 total), with Whisper as a fallback for ads ≤120s. TikTok ad library ads are kept only on an exact advertiser-name match.
3. The model plans 3 queries per platform → TikTok, YouTube and Instagram searches → the model triages relevance → creator medians for the top 12 relevant creators → keep posts ≥5× median → transcribe up to 8.
4. Reddit (4 queries → triage → 6 threads), review pages (Serper "<name> reviews" for the brand and the top 2 competitors, filtered to G2, Capterra, Trustpilot and similar → `exa:contents`), comments on the top 4 outliers, and Google reviews of the buyer's own businesses when the buyer is local. The model extracts quotes and **code keeps only verbatim ones**.

**Loman results (run `2612211220j3xz`).**
- Competitors found: Hostie, Slang AI, VoiceBit, Owner.com, Sadie and Maple (mined), plus others listed.
- Ads: 181 active Meta ads; 67 winners; 15 transcribed. Owner.com has 23 strong ads.
- Organic: 155 posts → 44 relevant → 5 outliers (best: a pizza shop's "types of calls you get" TikTok at 65× its creator's median).
- Voice of customer: 62 verbatim quotes, none dropped by the check.
- Cost: a fresh run is about $0.65 (LLM ≈ $0.45, tools ≈ 19 credits) and takes about 6 minutes.

**Known issues / next fixes.**
- Maple's real Meta page wasn't found: name search returned "The Maple" (a newsletter), and the domain guard rightly rejected it. Fixes to consider: Meta search by domain, or pinning pages per competitor.
- Sadie has no domain, so the guard can't check its page.
- TikTok ad library matches were 0 for every brand. Keep it best-effort.
- The model's competitor picks vary a little between runs (Kore.co and Ask Arthur came and went).

## 4c. Stages 5–9 as built (21 Dec 2026)

Code: Graphed git `main` (latest commits `9808bca` … `0f5068c`). **Not yet mirrored into `app/`.**

**Stage order:** intake → competitors → ads → organic → voc → **teardown** → **diagnosis** → *checkpoint 1* → **concepts** → *checkpoint 2* → **scripts** (write + QA + revise) → *checkpoint 3* → done. The teardown runs before the diagnosis because the sophistication read needs the competitor openings classified first.
- `packages/core/src/knowledge/`: `knowledge/*.md` is bundled into `embedded.ts` (`npm run -w @app/core embed`; the generated file is committed). `kb([[file, ["4.2","6.2",…]]])` returns named sections, so each stage sends only the doctrine it needs.
- `creative/teardown.ts`:
  - classifies up to 60 competitor ad openings into Schwartz buckets A–E, with relevance 0–2 (`ads.lead_bucket`, `ads.relevance`), and computes bucket weights by days running;
  - writes the patterns of winners and outliers to `patterns`, the cross-brand library, in batches of 7.
- `creative/diagnosis.ts`: the 25-field Schwartz worksheet, the LF8 ladder and a research summary, all citing Q/A/P/O ids. Ids that don't exist are dropped in code. Stored in `runs.diagnosis`.
- `creative/concepts.ts`: 10 concepts in two batches of 5 (with format hints), then a judge scoring 7 criteria 1–5 (out of 35). Autopilot picks the best concept per format.
- `creative/checker.ts`: code checks.
  - Errors fail a script: speaking pace (counting only spoken words) and %/$/× figures not found in the evidence.
  - Warnings only: total length, tension (≥75% ▲, no two ▼ in a row, ▼ beats no longer than about 2s), crisis position, the brand appearing too early for L4–L5, superlatives.
- `creative/scripts.ts`:
  - writes with the beat map for the length and format, then runs the checks;
  - QA scores the Schwartz 32, Story 25/26 and Psychology 21/22 checklists, with pass marks and critical/★/gate items enforced in code;
  - revises automatically (`caps.reviseLoops`) and keeps the best version, plus a pace-tightening pass;
  - the stage is resumable (finished scripts are kept) and isolates failures per script;
  - also `reviseWithNote` and a `.txt` export.
- `pipeline.ts`: `runPipeline` stops at each checkpoint in guided mode, and autopilot approves them itself. `approve(run, {notes, picks:[{n, lengths}]})`, `reviseScript`, `recheckRun`.
- CLI (`packages/jobs/src/research.ts`): `--approve [--notes] [--pick 5:30,6:60]`, `--revise <scriptId> --note`, `--recheck`, `--autopilot`. It writes `research-<run>.md` and `scripts-<run>/*.txt`.
- `llm.ts` **streams** every call. Long answers had hit a 504 gateway timeout at the Graphed LLM proxy.

**Loman guided run (`2612211220j3xz`).** Checkpoint files are in `research/`:
- **Checkpoint 1** (approved as is): dominant desire "stop missing phone orders during the rush", S3, cold L4 / warm L3 / retargeting L2, mechanism "Menu-to-Ticket Line".
- **Checkpoint 2**: 10 concepts scored 20–29 out of 35. Picks: #5 Try to Break It at 30s, #1 The Freezer Phone at 30s and #6 Count Before You Buy at 60s, each with the judge's fix.
- **Scripts page:** https://claude.ai/artifact/8FXXESkf68ngio5TX2YJiS (template in `research/scripts-page-template.html`).

**Deployed (21 Dec 2026, about 15:50 UTC)** from Graphed git `0f5068c`:
- **Dashboard** (private, Graphed login): https://svc-d6n9k81pyrv7t4qy.graphed.cloud. It shows the runs list only so far.
- **Infrastructure:** cloud Postgres `primary` with migrations 0001–0002 applied, and the `worker` job on `*/5`.
- **Running in the cloud** (no sandbox data at risk): `graphed exec --project script-builder --account act_01m6emm99qtsc7szhsmn0tpda3 --no-wait --timeout 3000 -- npm run research -- <args>`.
- **Reading data:** `graphed --format json databases query --database primary --project script-builder --account … -- "<sql>"` (read-only).
- Note: `--approve` continues the run inline, so the worker could in theory claim the run in the moment it is `queued`. That window is milliseconds against a 5-minute cron, so it's acceptable for now.

**Dashboard pages (deployed 21 Dec 2026, Graphed git `25d320e`):**
- `/`: a "New run" form (URL, brand, competitors, country, notes, autopilot), which queues a run for the worker; the runs list links to each run.
- `/runs/[id]`:
  - stage chips, a progress log while running, and the checkpoint panel (approve with notes; at checkpoint 2, tick concepts and set lengths);
  - scripts: timeline, QA bars, beat table, hooks, items needing client data, claims used, failing items, code checks, `.txt` download and "Revise this script" (a background job in the web process);
  - the scored concepts, the diagnosis and the research highlights.
- API routes: `POST /api/runs`, `POST /api/runs/[id]/approve`, `GET /api/runs/[id]/scripts/[sid]` (`.txt`), `POST /api/runs/[id]/scripts/[sid]/revise`.
- Smoke-tested on the built image with `graphed exec` (the image has no curl; use `node -e` with fetch).
- The free 0.5 GB sandbox can't typecheck the dashboard (out of memory); the deploy build typechecks it.

**Loman cloud re-run `2612211602xi5p`:**
- **Checkpoint 1:** approved as is. A new read: "keep my team on the guests", S5. See `research/loman-ai-2612211602xi5p-checkpoint-1.md`.
- **Checkpoint 2:** picks #5 Try to Break It at 30s, #1 Table Five, Take Three at 60s, #4 Count Your Rings at 60s (retargeted to cold), each with the judge's fix.
- **Scripts:** Table Five 96% passed, Try to Break It 92% passed. Count Your Rings 94% fails critical Schwartz 18: a parking claim that isn't in the dossier, so swap it to "directions" or confirm it.
- **Count Your Rings v2** (parking swapped for directions) passes 94%: Schwartz 32/32, Story 23/25, Psychology 38/42. Cost $0.45.
- **Checkpoint 3 approved by the user on 22 Dec 2026. The run is done**, with all three scripts passing. Total cost $6.47.
- **Page:** https://claude.ai/artifact/8FXXESkf68ngio5TX2YJiS (v2). Source: `research/loman-ai-2612211602xi5p-scripts.html`.

**Data-loss lesson (21 Dec 2026, about 15:36 UTC):** the free Graphed sandbox `sb-build` was recycled minutes after the last scripts finished. Its local Postgres held the whole Loman run, so the 60s *Count Before You Buy* script (passed, 93%) and *The Freezer Phone* v2 (passed after the brand-swap fix, 93%) were lost before they were exported. What survives: the checkpoint files in `research/`, the scripts page (v1 of the two 30s scripts) and all code in Graphed git. **Rule from now on:** never keep run data only in a sandbox. Either deploy (step 7) so runs live in the cloud database, or export each stage's output to this repo (or Graphed storage) as soon as it finishes. The run spent $9.94 in total.

**Cost lesson:** the run cost about $8.3 by the time 2 scripts were done. Over half was wasted on calls that hit output limits (diagnosis 12k, concepts 16k, QA 9k, writer 12k), which have all since been raised. The remainder is up to three write-and-score rounds per script, each carrying about 20k tokens of doctrine. **Next cost work:** prompt caching (Anthropic `cache_control` through OpenRouter) for the doctrine blocks, a fast-model QA pre-check, and per-stage budget estimates shown at each checkpoint.

## 5. Next steps

1. ~~Review all four knowledge files with the user, and confirm the story-timing choices in section 2.~~ **Done 21 Dec 2026** (decisions in section 2).
2. ~~`graphed clone eveoy-script-studio` (in the Graphed sandbox) and read `packages/engine` and `packages/core/src/studio.ts` to reuse the engine/core/dashboard skeleton. Then scaffold the new project with `graphed init script-builder --yes --account act_01m6emm99qtsc7szhsmn0tpda3`, or copy eveoy's structure.~~ **Done 21 Dec 2026.** eveoy findings are in section 3. Project `script-builder` registered and scaffolded (base@0.2.0: `core`, `dashboard`, `jobs` packages and an `example-daily` job to replace). The scaffold is committed as `d2863ce` on the Graphed remote's `main`; nothing is deployed yet. To resume in a fresh sandbox: `graphed clone script-builder --account act_01m6emm99qtsc7szhsmn0tpda3`. Still to do when building stage 0: add `packages/engine` (copy eveoy's `llm.ts`, `config.ts` and the embed tool, and embed `knowledge/*.md`, sent into the sandbox from this repo), and bump `engines.node` to `>=24` for native TypeScript.
3. ~~Test the untested tool refs (organic search, transcripts, comments, Reddit, reviews) with `catalog detail` and one live call each. Record their schemas here.~~ **Done 21 Dec 2026** (section 3, "More tool refs").
4. ~~Build stages 0–4 (research) and run them on Loman. Check that competitor discovery returns Slang AI, Hostie and VoiceBit.~~ **Done 21 Dec 2026** (section 4b). Report: `research/loman-ai-2612211220j3xz.md`.
5. ~~Build stages 5–9 with the knowledge files embedded as the prompt pack. Run guided on Loman and review with the user.~~ **Built and run 21 Dec 2026** (section 4c). Open items: mirror the new code into `app/`; review the Loman scripts with the user; prompt caching to cut cost.
6. ~~Delivery~~ **Done 22 Dec 2026** (built by the "Script builder workflow for advertising" session; Graphed git `c99a73d`). Covers the run brief page, the Google Doc through the `googledocs` connection (`con_01maf5ffsmntj054dbr95as8en`, tool `googledocs:GOOGLEDOCS_CREATE_DOCUMENT_MARKDOWN` taking `title` plus `markdown_text`), Markdown and `.txt` downloads, and one production handoff per script. Rules for handoffs:
   - Live-demo formats go to a live shoot with a crew brief, never to a generated style.
   - Fruit Kitchen is for food businesses only.
   - The UGC Studio app (`moze-ugc-studio`) takes `brandId`, `title`, `script` (spoken lines), `mode`, `gates`, `cap` and `note` at `POST /api/videos`. It needs a brand profile there first, and it only does one person talking to their own phone.
7. ~~Worker plus autopilot mode plus per-brand schedules~~ **Done 22 Dec 2026.** The worker queues due schedules (`enqueueDueSchedules`), and the Brands page holds schedule settings and "run now". **Autopilot run `2612222040hxhr` on Loman ran end to end with no human** in 24 min (20:40 to 21:04 UTC) for $5.72:
   - Research, then the three checkpoints approved by autopilot, then delivery: the brief, a Google Doc (`1LFowPRrj20y18VLGr2ZV74wstNRfFkOB-x0HOm_YrPk`) and the handoffs.
   - Scripts: Worst Caller Gauntlet (30s, demo) passed, and My Regulars Would Hate It (15s, testimonial) passed. **The Phone Kid (60s skit) stayed below the bar after 3 versions** (Schwartz 31/32, but critical item 18 failed: an unsupported claim).
   - **Two bugs found and fixed (Graphed git `d093283`, deployed):**
     - Style picks were matched to scripts by list position, so they landed on the wrong scripts (The Phone Kid got the testimonial's style). They are now matched by script id (`S<id>`).
     - Scripts below the bar were handed off to production. Now only scripts that passed QA get a handoff; the rest are logged as held for a human.
   - Handoffs were rebuilt: Worst Caller Gauntlet goes to a live shoot, My Regulars Would Hate It goes to `human-ugc`, and The Phone Kid is held.
   - **Open:** no brand has a schedule set yet (`brands.schedule` is null for Loman). Set one on the Brands page to turn on recurring runs.
8. Repo-side Claude Code skill (`.claude/skills/script-builder/`) that can run the same pipeline interactively by calling the deployed app or the Graphed CLI.

## 6. Resuming in a new session

Open a new session on this repo (latest branch: `claude/amazing-hopper-4nttuk`) and say:

> Read HANDOFF.md and the knowledge/ files, then continue from the first "Next steps" item not marked done.
