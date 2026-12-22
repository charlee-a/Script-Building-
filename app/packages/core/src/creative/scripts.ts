// Stage 8-9. Scripts + QA -> CHECKPOINT 3. For each chosen concept and length: write a beat-by-beat script with hook
// variants, run the deterministic checks, score it on the Schwartz (32), Story (26) and Psychology (22) checklists,
// and revise automatically below the pass marks (at most caps.reviseLoops times). The best version is kept.
import { chatJSON } from "../llm";
import { pool } from "../graphed";
import { getDb } from "../db/index";
import { kb, preamble, type KFile } from "../knowledge/index";
import type { Ctx } from "../research/ctx";
import { productBlock } from "./diagnosis";
import { diagnosisBrief } from "./concepts";
import { checkBeats, hasErrors, spoken, type Beat, type Finding } from "./checker";

const SCHWARTZ_CRITICAL = [1, 2, 3, 4, 7, 8, 18, 31];
const STORY_STAR = [1, 2, 3, 6, 8, 10, 11, 15];
const PSYCH_GATES = [1, 3, 5, 11, 14, 21];

function beatMapRefs(format: string, lengthS: number): [KFile, string[]][] {
  const map = format === "ai_drama" ? "3.7" : lengthS <= 20 ? "3.3" : lengthS <= 40 ? "3.4" : lengthS <= 70 ? "3.5" : "3.6";
  const extra = ["music", "skit", "ugc_talking_head", "customer_testimonial", "founder"].includes(format) ? ["3.8"] : [];
  return [["story-structure", ["1.3", "1.4", "3.1", "3.2", map, ...extra, "4", "5.2", "5.4"]]];
}

const WRITER_SYSTEM = (format: string, lengthS: number) =>
  `You are a senior direct-response video scriptwriter. Schwartz decides what to say, Alderson's story structure decides how it unfolds in time, Cashvertising is the psychology layer. Write for the screen: every beat has spoken words (VO or dialogue), on-screen text, the visual and sound. Never invent facts, numbers, testimonials or customers: use only claims and proof given, mark dramatizations, and write "[needs client data]" where a real fact is missing. Return only JSON.\n\n${preamble("story-structure")}\n\n${kb([
    ...beatMapRefs(format, lengthS),
    ["breakthrough-advertising", ["6.3", "6.4", "7", "8"]],
    ["cashvertising", ["4", "6"]],
    ["story-prompts", ["10", "11"]],
  ])}`;

const SCRIPT_SHAPE = `{"title":"","brief":{"desire":"","audience":"","awareness":"","sophistication":"","mechanism":"","theme":"","protagonist":"","antagonists":"","climax_skill":"","product_role":"","seed":""},"beats":[{"t0":0,"t1":3,"marker":"hook","tension":"▲","vo":"","on_screen":"","visual":"","sfx_music":"","schwartz":"","emotion":"-"}],"hooks":[{"spoken":"","visual":"","on_screen":"","pattern":0}],"cta":"","episodes":null,"lyrics":null,"claims_used":[""],"needs_client_data":[""],"production_notes":""}`;

function formatRules(format: string, lengthS: number) {
  if (format === "ai_drama") return `FORMAT: AI drama serial. Choose 3-5 episodes (story-structure §3.7); each episode is about ${lengthS}s. Put them in "episodes": [{"n":1,"title":"","beats":[...same beat shape...],"cliffhanger":""}] and leave "beats" as the episode-1 beats. Label it as a dramatization in production_notes.`;
  if (format === "music") return `FORMAT: music ad (story-structure §3.8). Put the song in "lyrics": {"sections":[{"name":"verse 1","lines":[""]}],"chorus_hook":""}; beats carry the lyric lines as vo with timings, plus the visuals.`;
  return `FORMAT: ${format}. Length ${lengthS}s.`;
}

async function writeScript(c: Ctx, concept: any, lengthS: number, extra = ""): Promise<any> {
  return chatJSON<any>({
    meter: c.meter,
    tier: "smart",
    label: "script",
    maxTokens: 20000,
    system: WRITER_SYSTEM(concept.format, lengthS),
    user: `${productBlock(c)}\n\n${diagnosisBrief(c.run.diagnosis)}\n\n# CONCEPT (approved at checkpoint 2)\n${JSON.stringify(concept)}\n${c.run.stages?.cp2?.notes ? `# NOTES FROM THE USER AT CHECKPOINT 2\n${c.run.stages.cp2.notes}\n` : ""}${extra}
TASK: Write the ${lengthS}s script for this concept. ${formatRules(concept.format, lengthS)}
- Follow the beat map for this length: hook at a disturbance, crisis at about 55-75% (30s+), product as catalyst after the crisis (unless the audience is product-aware or most aware), the customer acts at the climax, short resolution, CTA on the emotional peak.
- Tag every beat ▲ or ▼ (at least 75% of runtime ▲; never two ▼ in a row). marker = hook | grounding | escalation | recommitment | crisis | breath | threshold | climax | resolution_cta.
- Spoken words must fit the time: about 2.5 words per second at most (a 3s beat holds about 7 words; count them). Dialogue between two speakers counts in full.
- Keep it tight: visual 20 words or fewer per beat, sound 10 words or fewer.
- The opening's spoken line, frame-1 visual and on-screen text carry ONE thought from the concept's matrix cell.
- hooks: 3-5 alternative openings (same cell or neighbouring cells, different §6.4 patterns) that fit the same body.
- claims_used: every factual claim in the script, copied from the dossier or proof. needs_client_data: anything that must be confirmed.
Return JSON: ${SCRIPT_SHAPE}`,
  });
}

function allBeats(s: any): { beats: Beat[]; label?: string }[] {
  if (Array.isArray(s?.episodes) && s.episodes.length) return s.episodes.map((e: any) => ({ beats: e.beats || [], label: `episode ${e.n}` }));
  return [{ beats: s?.beats || [] }];
}

function evidenceText(c: Ctx, quotes: string[]) {
  const d = c.run.dossier || {};
  return [JSON.stringify(d.claims || []), JSON.stringify(d.offer || {}), JSON.stringify(c.run.brief || {}), JSON.stringify(c.brand.profile || {}), ...quotes].join(" ");
}

function runChecks(c: Ctx, s: any, lengthS: number, concept: any, quotes: string[]): Finding[] {
  const ev = evidenceText(c, quotes);
  const names = [c.brand.name, c.run.dossier?.product_name].filter(Boolean);
  return allBeats(s).flatMap((e) => checkBeats(e.beats, lengthS, { evidenceText: ev, neverSay: c.brand.profile?.never_say, awareness: concept.awareness, brandNames: names, label: e.label }));
}

/** Scores the three checklists in code from the judge's per-item answers. */
export function scoreQA(qa: any, lengthS: number, serial: boolean) {
  const yes = (arr: any[], n: number) => !!(arr || []).find((x) => Number(x.n) === n && (x.yes === true || x.yes === "yes"));
  const sch = qa?.schwartz || [], sto = qa?.story || [], psy = qa?.psychology || [];
  const sTotal = Array.from({ length: 32 }, (_, i) => i + 1).filter((n) => yes(sch, n)).length;
  const sCritFail = SCHWARTZ_CRITICAL.filter((n) => !yes(sch, n));
  const storyItems = Array.from({ length: lengthS <= 20 ? 20 : serial ? 26 : 25 }, (_, i) => i + 1);
  const stTotal = storyItems.filter((n) => yes(sto, n)).length;
  const stNeed = lengthS <= 20 ? 17 : serial ? 24 : 21;
  const stStarFail = STORY_STAR.filter((n) => storyItems.includes(n) && !yes(sto, n));
  const fear = !!qa?.fear_used;
  const pItems = Array.from({ length: fear ? 22 : 21 }, (_, i) => i + 1);
  const pScore = (n: number) => Math.max(0, Math.min(2, Number((psy.find((x: any) => Number(x.n) === n) || {}).score) || 0));
  const pTotal = pItems.reduce((a, n) => a + pScore(n), 0);
  const pMax = pItems.length * 2;
  const pGateFail = [...PSYCH_GATES, ...(fear ? [22] : [])].filter((n) => pScore(n) === 0);
  const schwartz = { score: sTotal, max: 32, pass: sTotal >= 26 && !sCritFail.length, critical_failed: sCritFail };
  const story = { score: stTotal, max: storyItems.length, pass: stTotal >= stNeed && !stStarFail.length, star_failed: stStarFail, needed: stNeed };
  const psychology = { score: pTotal, max: pMax, pass: pTotal >= Math.ceil(pMax * 0.75) && !pGateFail.length, gates_failed: pGateFail };
  const pct = (sTotal / 32 + stTotal / storyItems.length + pTotal / pMax) / 3;
  return { schwartz, story, psychology, pct: Math.round(pct * 100), pass: schwartz.pass && story.pass && psychology.pass };
}

async function judgeScript(c: Ctx, s: any, lengthS: number, concept: any) {
  const qa = await chatJSON<any>({
    meter: c.meter,
    tier: "smart",
    label: "script-qa",
    maxTokens: 16000,
    system: `You are a strict script QA reviewer. Answer every checklist item honestly; a "yes" must be clearly true of the script as written. Items that don't apply to this script count as yes (say "n/a" in the note). Return only JSON.\n\n${kb([
      ["breakthrough-advertising", ["10"]],
      ["story-structure", ["7"]],
      ["cashvertising", ["7"]],
    ])}`,
    user: `${diagnosisBrief(c.run.diagnosis)}\n# CONCEPT\n${JSON.stringify({ format: concept.format, audience: concept.audience, awareness: concept.awareness, matrix_cell: concept.matrix_cell, desire: concept.desire, central_claim: concept.central_claim })}\n# SCRIPT (${lengthS}s)\n${JSON.stringify(s)}
TASK: Score this script on all three checklists. Schwartz items 1-32: yes/no. Story items 1-${lengthS <= 20 ? 20 : 26}: yes/no. Psychology items 1-22: score 0/1/2 (item 22 only if fear is used). Leave the note empty ("") for every yes and every 2; for each "no" or score below 2, the note says what's wrong and the fix in 25 words or fewer (quote the line). Then list the 3-6 most important fixes in priority order.
Return JSON: {"schwartz":[{"n":1,"yes":true,"note":""}],"story":[{"n":1,"yes":true,"note":""}],"psychology":[{"n":1,"score":2,"note":""}],"fear_used":false,"top_fixes":[""]}`,
  });
  return { ...qa, score: scoreQA(qa, lengthS, concept.format === "ai_drama") };
}

function failingItems(qa: any): string[] {
  const out: string[] = [];
  for (const x of qa?.schwartz || []) if (!(x.yes === true || x.yes === "yes")) out.push(`Schwartz ${x.n}${SCHWARTZ_CRITICAL.includes(Number(x.n)) ? " [CRITICAL]" : ""}: ${x.note}`);
  for (const x of qa?.story || []) if (!(x.yes === true || x.yes === "yes")) out.push(`Story ${x.n}${STORY_STAR.includes(Number(x.n)) ? " [★]" : ""}: ${x.note}`);
  for (const x of qa?.psychology || []) if (Number(x.score) < 2) out.push(`Psychology ${x.n} (${x.score}/2)${PSYCH_GATES.includes(Number(x.n)) ? " [GATE]" : ""}: ${x.note}`);
  return out;
}

const wc = (s = "") => (spoken(s).match(/[A-Za-z0-9$%'’-]+/g) || []).length;
const isPace = (f: Finding[]) => f.some((x) => x.rule === "pace" && x.level === "error");

/** Pace fix: the model can't count, so give it each beat's word count and budget and let it rewrite only the spoken lines. */
async function tighten(c: Ctx, s: any): Promise<any> {
  const groups = allBeats(s);
  const rows = groups.flatMap((g, gi) => g.beats.map((b, bi) => ({ gi, bi, t: `${b.t0}-${b.t1}s`, marker: b.marker, words: wc(b.vo), budget: Math.max(2, Math.floor((Number(b.t1) - Number(b.t0)) * 2.5)), vo: b.vo || "" })));
  const out = await chatJSON<any>({
    meter: c.meter,
    tier: "fast",
    label: "tighten",
    system: "You tighten spoken lines in a video ad script so they can be said in the time. Return only JSON.",
    user: `# BEATS (k | episode | time | marker | words now | word budget | spoken line)\n${rows.map((r, k) => `${k} | ${r.gi + 1} | ${r.t} | ${r.marker} | ${r.words} | ${r.budget} | ${r.vo}`).join("\n")}
TASK: Rewrite the spoken line of every beat that is over its budget so it fits the budget (count the words). Keep the meaning, the speaker labels, the hook's opening words, every claim exactly as worded, and the voice. Cut filler first, then whole sentences that the visuals already carry. Don't touch beats that fit.
Return JSON: {"beats":[{"k":0,"vo":"..."}]}`,
  });
  const next = JSON.parse(JSON.stringify(s));
  const target = allBeats(next);
  for (const x of out.beats || []) {
    const r = rows[Number(x.k)];
    if (r && typeof x.vo === "string" && x.vo.trim()) target[r.gi].beats[r.bi].vo = x.vo.trim();
  }
  return next;
}

const better = (a: any, b: any) => (Number(!!a.passed) - Number(!!b.passed)) || ((a.qa?.score?.pct || 0) - (b.qa?.score?.pct || 0));

async function quoteTexts(runId: string) {
  return (await getDb().selectFrom("voc_quotes").select("quote").where("run_id", "=", runId).execute()).map((q) => q.quote);
}

/** Write -> check -> QA -> revise (up to caps.reviseLoops), keeping the best version. */
async function produce(c: Ctx, concept: any, lengthS: number, quotes: string[], start?: { data: any; note?: string }) {
  let data = start?.data ?? (await writeScript(c, concept, lengthS));
  let checks = runChecks(c, data, lengthS, concept, quotes);
  let qa = await judgeScript(c, data, lengthS, concept);
  let cur = { data, checks, qa, passed: qa.score.pass && !hasErrors(checks) };
  const tried = [cur];
  for (let loop = 0; loop < c.caps.reviseLoops && !cur.passed; loop++) {
    const fixes = [...cur.checks.filter((x) => x.level === "error").map((x) => `CHECK: ${x.text}`), ...(cur.qa.top_fixes || []).map((x: string) => `FIX: ${x}`), ...failingItems(cur.qa)];
    data = await writeScript(c, concept, lengthS, `\n# CURRENT SCRIPT (revise it; keep what works)\n${JSON.stringify(cur.data)}\n# QA RESULT: ${JSON.stringify(cur.qa.score)}\n# FIX EVERY ONE OF THESE\n${fixes.join("\n")}\n`);
    checks = runChecks(c, data, lengthS, concept, quotes);
    qa = await judgeScript(c, data, lengthS, concept);
    cur = { data, checks, qa, passed: qa.score.pass && !hasErrors(checks) };
    tried.push(cur);
  }
  let best = [...tried].sort((a, b) => better(b, a))[0];
  best = await fixPace(c, best, concept, lengthS, quotes);
  return { best, versions: tried.length };
}

/** If only the pace check fails, tighten the spoken lines (twice at most), re-check and re-score; keep it if QA still passes. */
async function fixPace(c: Ctx, cur: any, concept: any, lengthS: number, quotes: string[]) {
  let data = cur.data;
  for (let i = 0; i < 2 && isPace(runChecks(c, data, lengthS, concept, quotes)); i++) data = await tighten(c, data);
  if (data === cur.data) return cur;
  const checks = runChecks(c, data, lengthS, concept, quotes);
  const qa = await judgeScript(c, data, lengthS, concept);
  const next = { data, checks, qa, passed: qa.score.pass && !hasErrors(checks) };
  return better(next, cur) >= 0 ? next : cur;
}

export async function scripts(c: Ctx) {
  const db = getDb();
  const chosen = await db.selectFrom("concepts").selectAll().where("run_id", "=", c.run.id).where("chosen", "=", true).orderBy("n").execute();
  if (!chosen.length) throw new Error("No concepts chosen at checkpoint 2");
  const quotes = await quoteTexts(c.run.id);
  const existing = await db.selectFrom("scripts").selectAll().where("run_id", "=", c.run.id).execute();
  const jobs = chosen.flatMap((k) => ((k.lengths as number[]) || c.caps.defaultLengths).map((len) => ({ k, len: Number(len) })));
  const failed: string[] = [];
  const results = await pool(jobs, 2, async ({ k, len }) => {
    try {
      const have = existing.find((s) => Number(s.concept_id) === Number(k.id) && s.length_s === len);
      if (have) {
        // resume: keep finished scripts; only repair a pace-only failure
        if (have.passed || !isPace((have.checks as any[]) || []) || hasErrors(((have.checks as any[]) || []).filter((x: any) => x.rule !== "pace"))) return { n: k.n, len, passed: !!have.passed, pct: (have.qa as any)?.score?.pct, versions: 0, kept: true };
        const fixed = await fixPace(c, { data: have.data, checks: have.checks, qa: have.qa, passed: have.passed }, k.data, len, quotes);
        await db.updateTable("scripts").set({ data: JSON.stringify(fixed.data), checks: JSON.stringify(fixed.checks), qa: JSON.stringify(fixed.qa), passed: fixed.passed, updated_at: new Date() }).where("id", "=", have.id).execute();
        await c.log(`concept ${k.n} at ${len}s: pace tightened, ${fixed.passed ? "passed" : "still below the bar"}`, fixed.qa?.score);
        return { n: k.n, len, passed: fixed.passed, pct: fixed.qa?.score?.pct, versions: 0, tightened: true };
      }
      const { best, versions } = await produce(c, k.data, len, quotes);
      await db.insertInto("scripts").values({
        run_id: c.run.id, concept_id: Number(k.id), length_s: len, version: 1, data: JSON.stringify(best.data), checks: JSON.stringify(best.checks),
        qa: JSON.stringify(best.qa), passed: best.passed, history: JSON.stringify([]),
      }).execute();
      await c.log(`concept ${k.n} at ${len}s: ${best.passed ? "passed" : "below the bar"} after ${versions} version(s)`, best.qa.score);
      return { n: k.n, len, passed: best.passed, pct: best.qa.score.pct, versions };
    } catch (e: any) {
      if (e?.constructor?.name === "CapError") throw e;
      failed.push(`concept ${k.n} at ${len}s: ${String(e?.message || e).slice(0, 200)}`);
      await c.log(`concept ${k.n} at ${len}s failed: ${String(e?.message || e).slice(0, 300)}`, null, "error");
      return null;
    }
  });
  if (failed.length) throw new Error(`${failed.length} script(s) failed (finished ones are kept; re-run to retry): ${failed.join("; ")}`);
  const ok = results.filter(Boolean) as any[];
  return { scripts: ok.length, passed: ok.filter((r) => r.passed).length, results: ok };
}

/** Re-run the deterministic checks on every script of the run (no LLM), e.g. after a checker fix. */
export async function recheckScripts(c: Ctx) {
  const db = getDb();
  const quotes = await quoteTexts(c.run.id);
  const rows = await db.selectFrom("scripts").selectAll().where("run_id", "=", c.run.id).execute();
  const out: any[] = [];
  for (const s of rows) {
    const k = await db.selectFrom("concepts").selectAll().where("id", "=", s.concept_id).executeTakeFirstOrThrow();
    const checks = runChecks(c, s.data, s.length_s, k.data, quotes);
    const passed = !!(s.qa as any)?.score?.pass && !hasErrors(checks);
    await db.updateTable("scripts").set({ checks: JSON.stringify(checks), passed, updated_at: new Date() }).where("id", "=", s.id).execute();
    out.push({ id: Number(s.id), concept: k.n, length_s: s.length_s, passed, errors: checks.filter((x) => x.level === "error").length });
  }
  return out;
}

/** Revise one script with the user's note (top priority), re-check and re-score. The previous version goes to history. */
export async function reviseWithNote(c: Ctx, scriptId: number, note: string) {
  const db = getDb();
  const s = await db.selectFrom("scripts").selectAll().where("id", "=", scriptId).executeTakeFirstOrThrow();
  const k = await db.selectFrom("concepts").selectAll().where("id", "=", s.concept_id).executeTakeFirstOrThrow();
  const quotes = await quoteTexts(c.run.id);
  const data = await writeScript(c, k.data, s.length_s, `\n# CURRENT SCRIPT\n${JSON.stringify(s.data)}\n# THE USER'S NOTE (top priority: it overrides the method where they conflict; keep everything it doesn't touch)\n${note}\n`);
  const { best } = await produce(c, k.data, s.length_s, quotes, { data, note });
  const history = [...((s.history as any[]) || []), { version: s.version, data: s.data, qa: s.qa, checks: s.checks, passed: s.passed, note: s.note }];
  await db.updateTable("scripts").set({ data: JSON.stringify(best.data), checks: JSON.stringify(best.checks), qa: JSON.stringify(best.qa), passed: best.passed, note, version: s.version + 1, history: JSON.stringify(history), updated_at: new Date() }).where("id", "=", scriptId).execute();
  return { version: s.version + 1, passed: best.passed, score: best.qa.score };
}

/** Plain-text export of one script (the .txt deliverable). */
export function scriptText(s: { length_s: number; version: number; data: any; qa: any; passed: boolean | null; checks: any }, concept: any, brand: string): string {
  const d = s.data || {};
  const L: string[] = [];
  const pad = (x: any) => String(x).padStart(2, "0");
  const beatsBlock = (beats: Beat[]) =>
    beats.forEach((b) => {
      L.push(`[${pad(b.t0)}-${pad(b.t1)}s] ${String(b.marker || "").toUpperCase()} ${b.tension || ""}`);
      if (b.vo) L.push(`  VO/DIALOGUE: ${b.vo}`);
      if (b.on_screen) L.push(`  ON SCREEN:   ${b.on_screen}`);
      if (b.visual) L.push(`  VISUAL:      ${b.visual}`);
      if (b.sfx_music) L.push(`  SOUND:       ${b.sfx_music}`);
      L.push("");
    });
  L.push(`${brand} · ${d.title || concept.title} · ${concept.format} · ${s.length_s}s · v${s.version}`, "=".repeat(70), "");
  L.push(`Audience: ${concept.audience} (${concept.awareness}, ${concept.matrix_cell})`, `Desire: ${concept.desire}`, `Central claim: ${concept.central_claim}`, `Theme: ${d.brief?.theme || concept.theme}`, "");
  if (Array.isArray(d.episodes) && d.episodes.length) d.episodes.forEach((e: any) => { L.push(`--- EPISODE ${e.n}: ${e.title || ""} ---`, ""); beatsBlock(e.beats || []); if (e.cliffhanger) L.push(`Cliffhanger: ${e.cliffhanger}`, ""); });
  else beatsBlock(d.beats || []);
  if (d.lyrics?.sections) { L.push("LYRICS"); for (const sec of d.lyrics.sections) L.push(`[${sec.name}]`, ...(sec.lines || []), ""); }
  if (d.hooks?.length) { L.push("ALTERNATIVE HOOKS"); d.hooks.forEach((h: any, i: number) => L.push(`${i + 1}. "${h.spoken}" | visual: ${h.visual} | on screen: ${h.on_screen}`)); L.push(""); }
  if (d.cta) L.push(`CTA: ${d.cta}`, "");
  if (d.claims_used?.length) L.push("Claims used:", ...d.claims_used.map((x: string) => `- ${x}`), "");
  if (d.needs_client_data?.length) L.push("Needs client data:", ...d.needs_client_data.map((x: string) => `- ${x}`), "");
  const sc = s.qa?.score;
  if (sc) L.push(`QA: Schwartz ${sc.schwartz.score}/32, Story ${sc.story.score}/${sc.story.max}, Psychology ${sc.psychology.score}/${sc.psychology.max} · ${s.passed ? "PASSED" : "below the bar"}`);
  const warn = ((s.checks as any[]) || []).filter((x) => x.level !== "info");
  if (warn.length) L.push("Checks:", ...warn.map((x) => `- [${x.level}] ${x.text}`));
  if (d.production_notes) L.push("", `Production notes: ${d.production_notes}`);
  return L.join("\n");
}
