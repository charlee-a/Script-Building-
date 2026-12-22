// Run lifecycle: create, claim with a lease (worker pattern from moze-ugc-studio), run research stages 0-4 in order.
// A stage that finished is skipped on resume; a stage that crashed is cleaned and re-run.
import { sql } from "kysely";
import { getDb } from "./db/index";
import type { Brief, Caps } from "./db/types";
import { newMeter, spentUsd, type Meter } from "./llm";
import { DEFAULT_CAPS, makeLogger, type Ctx, type Run, type Brand } from "./research/ctx";
import { intake } from "./research/intake";
import { discoverCompetitors } from "./research/competitors";
import { mineAds } from "./research/ads";
import { organic } from "./research/organic";
import { voc } from "./research/voc";
import { teardown } from "./creative/teardown";
import { diagnosis } from "./creative/diagnosis";
import { concepts, autoPick } from "./creative/concepts";
import { scripts, reviseWithNote, recheckScripts } from "./creative/scripts";
import { deliver } from "./delivery/index";

export const RESEARCH_STAGES = ["intake", "competitors", "ads", "organic", "voc"] as const;
export const STAGES = [...RESEARCH_STAGES, "teardown", "diagnosis", "concepts", "scripts", "deliver"] as const;
export type StageName = (typeof STAGES)[number];

const STAGE_FN: Record<StageName, (c: Ctx) => Promise<any>> = {
  intake,
  competitors: discoverCompetitors,
  ads: mineAds,
  organic,
  voc,
  teardown,
  diagnosis,
  concepts,
  scripts,
  deliver,
};

/** The three approval gates: after the diagnosis, after the concepts, after the scripts. */
export const CHECKPOINT_AFTER: Partial<Record<StageName, "cp1" | "cp2" | "cp3">> = { diagnosis: "cp1", concepts: "cp2", scripts: "cp3" };
export const CHECKPOINT_LABEL = { cp1: "1: market diagnosis and research summary", cp2: "2: scored concepts", cp3: "3: full scripts" } as const;

/** Rows a stage writes, deleted before it is (re-)run so a retry never duplicates evidence. */
async function cleanStage(runId: string, stage: StageName) {
  const db = getDb();
  if (stage === "competitors") await db.deleteFrom("competitors").where("run_id", "=", runId).execute();
  if (stage === "ads") await db.deleteFrom("ads").where("run_id", "=", runId).execute();
  if (stage === "organic") await db.deleteFrom("organic_posts").where("run_id", "=", runId).execute();
  if (stage === "voc") await db.deleteFrom("voc_quotes").where("run_id", "=", runId).execute();
  if (stage === "teardown") {
    await db.deleteFrom("patterns").where("run_id", "=", runId).execute();
    await db.updateTable("ads").set({ relevance: null, lead_bucket: null }).where("run_id", "=", runId).execute();
  }
  if (stage === "diagnosis") await db.updateTable("runs").set({ diagnosis: null }).where("id", "=", runId).execute();
  if (stage === "concepts") await db.deleteFrom("concepts").where("run_id", "=", runId).execute(); // scripts cascade
  if (stage === "deliver") await db.deleteFrom("deliveries").where("run_id", "=", runId).execute();
  // scripts are not cleaned: the stage resumes, keeping finished scripts (delete rows to redo them)
}

export const newId = () => new Date().toISOString().replace(/[-:.TZ]/g, "").slice(2, 12) + Math.random().toString(36).slice(2, 6);
const slug = (s: string) => s.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

export async function upsertBrand(input: { name: string; domain?: string | null }): Promise<string> {
  const db = getDb();
  const id = slug(input.domain || input.name);
  await db
    .insertInto("brands")
    .values({ id, name: input.name, domain: input.domain ?? null })
    .onConflict((oc) => oc.column("id").doUpdateSet({ name: input.name, updated_at: new Date() }))
    .execute();
  return id;
}

export async function createRun(input: { brandId?: string; brandName: string; productUrl: string; brief?: Brief; mode?: "guided" | "autopilot"; caps?: Partial<Caps>; by?: string | null }): Promise<string> {
  const url = new URL(input.productUrl.trim());
  const brandId = input.brandId || await upsertBrand({ name: input.brandName.trim(), domain: url.hostname.replace(/^www\./, "") });
  const id = newId();
  await getDb()
    .insertInto("runs")
    .values({ id, brand_id: brandId, product_url: url.toString(), brief: JSON.stringify(input.brief || {}), mode: input.mode || "guided", caps: JSON.stringify(input.caps || {}), created_by: input.by ?? null })
    .execute();
  return id;
}

const LEASE_MIN = 15;

/** Claim the oldest queued run, or one whose lease expired (a crashed worker). Returns its id or null. */
export async function claimRun(owner: string): Promise<string | null> {
  const r = await sql<{ id: string }>`
    update runs set status = 'running', lease_owner = ${owner}, lease_until = now() + (${LEASE_MIN} * interval '1 minute'), updated_at = now()
    where id = (
      select id from runs
      where status = 'queued' or (status = 'running' and lease_until < now())
      order by created_at limit 1 for update skip locked
    )
    returning id`.execute(getDb());
  return r.rows[0]?.id ?? null;
}

async function renewLease(runId: string, owner: string) {
  await getDb()
    .updateTable("runs")
    .set({ lease_until: sql`now() + (${LEASE_MIN} * interval '1 minute')` as any, updated_at: new Date() })
    .where("id", "=", runId)
    .where("lease_owner", "=", owner)
    .execute();
}

async function saveUsage(runId: string, m: Meter) {
  await getDb()
    .updateTable("runs")
    .set({ usage: JSON.stringify({ llm_usd: +m.llm_usd.toFixed(4), llm_in: m.llm_in, llm_out: m.llm_out, tool_credits: +m.tool_credits.toFixed(4), tool_calls: m.tool_calls, total_usd: +spentUsd(m).toFixed(3) }) })
    .where("id", "=", runId)
    .execute();
}

/** Runs every stage that isn't done yet, stopping at a checkpoint in guided mode. The caller must hold the lease
 *  (claimRun) or own the run (CLI). `only` re-runs just those stages (and ignores checkpoints). */
export async function runPipeline(runId: string, owner: string, opts: { echo?: boolean; only?: StageName[] } = {}): Promise<{ status: string; stage: string }> {
  const db = getDb();
  const row = await db.selectFrom("runs").selectAll().where("id", "=", runId).executeTakeFirstOrThrow();
  const brand = await db.selectFrom("brands").selectAll().where("id", "=", row.brand_id).executeTakeFirstOrThrow();
  const caps: Caps = { ...DEFAULT_CAPS, ...(row.caps || {}) };
  const u: any = row.usage || {};
  const meter = newMeter(caps.usdCap, { llm_usd: u.llm_usd || 0, llm_in: u.llm_in || 0, llm_out: u.llm_out || 0, tool_credits: u.tool_credits || 0, tool_calls: u.tool_calls || 0 });
  let stage: string = row.stage;
  const log = makeLogger(runId, () => stage, opts.echo);
  const run: Run = { ...(row as any) };
  const stages: Record<string, any> = { ...(row.stages || {}) };
  run.stages = stages;
  const ctx: Ctx = { run, brand: brand as any, caps, meter, stage, log };

  const persist = async (patch: Record<string, any> = {}) => {
    await db.updateTable("runs").set({ stages: JSON.stringify(stages), stage, updated_at: new Date(), ...patch }).where("id", "=", runId).execute();
    await saveUsage(runId, meter);
  };

  for (const s of STAGES) {
    if (opts.only && !opts.only.includes(s)) continue;
    if (!(stages[s]?.status === "done" && !opts.only)) {
      stage = s;
      ctx.stage = s;
      await cleanStage(runId, s);
      stages[s] = { status: "running", started_at: new Date().toISOString() };
      await persist({ status: "running", error: null });
      const t0 = Date.now();
      try {
        const summary = await STAGE_FN[s](ctx);
        stages[s] = { ...stages[s], status: "done", finished_at: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), summary };
        await log(`done in ${Math.round((Date.now() - t0) / 1000)}s`, summary);
        await persist();
        await renewLease(runId, owner);
      } catch (e: any) {
        const msg = String(e?.message || e).slice(0, 1000);
        stages[s] = { ...stages[s], status: "error", finished_at: new Date().toISOString(), error: msg };
        await log(`failed: ${msg}`, { stack: String(e?.stack || "").slice(0, 2000) }, "error");
        await persist({ status: "error", error: `${s}: ${msg}`, lease_owner: null, lease_until: null });
        throw e;
      }
    }
    const cp = CHECKPOINT_AFTER[s];
    if (cp && !opts.only && stages[cp]?.status !== "done") {
      if (row.mode === "autopilot") {
        if (cp === "cp2") await autoPick(runId, caps.autopilotPicks, []);
        stages[cp] = { status: "done", approved_by: "autopilot", at: new Date().toISOString() };
        await log(`checkpoint ${CHECKPOINT_LABEL[cp]}: approved by autopilot`);
        await persist();
      } else {
        stage = cp;
        stages[cp] = { status: "waiting", since: new Date().toISOString() };
        await log(`waiting at checkpoint ${CHECKPOINT_LABEL[cp]}`);
        await persist({ status: "checkpoint", lease_owner: null, lease_until: null });
        return { status: "checkpoint", stage: cp };
      }
    }
  }
  stage = "done";
  await persist({ status: "done", lease_owner: null, lease_until: null });
  return { status: "done", stage: "done" };
}

/** Kept for the research-only CLI path. */
export const runResearch = (runId: string, owner: string, opts: { echo?: boolean; only?: StageName[] } = {}) =>
  runPipeline(runId, owner, { ...opts, only: opts.only || [...RESEARCH_STAGES] });

/** Approve the checkpoint a run is waiting at. At checkpoint 2, `picks` chooses concepts (by number) and their lengths.
 *  The run is queued again, so the worker (or the CLI) continues it. */
export async function approve(runId: string, input: { by?: string | null; notes?: string; picks?: { n: number; lengths?: number[] }[] } = {}) {
  const db = getDb();
  const row = await db.selectFrom("runs").selectAll().where("id", "=", runId).executeTakeFirstOrThrow();
  const cp = row.stage as "cp1" | "cp2" | "cp3";
  if (row.status !== "checkpoint" || !["cp1", "cp2", "cp3"].includes(cp)) throw new Error(`Run ${runId} is not waiting at a checkpoint (status ${row.status}, stage ${row.stage})`);
  const caps: Caps = { ...DEFAULT_CAPS, ...(row.caps || {}) };
  if (cp === "cp2") {
    if (!input.picks?.length) throw new Error("Checkpoint 2 needs picks: which concepts to script (e.g. [{n:2,lengths:[30,60]}])");
    await db.updateTable("concepts").set({ chosen: false }).where("run_id", "=", runId).execute();
    for (const p of input.picks) {
      const r = await db.updateTable("concepts").set({ chosen: true, lengths: JSON.stringify(p.lengths?.length ? p.lengths : caps.defaultLengths) }).where("run_id", "=", runId).where("n", "=", p.n).executeTakeFirst();
      if (!Number(r.numUpdatedRows)) throw new Error(`No concept ${p.n} in run ${runId}`);
    }
  }
  const stages = { ...(row.stages || {}) } as Record<string, any>;
  stages[cp] = { status: "done", approved_by: input.by ?? null, at: new Date().toISOString(), notes: input.notes || null, picks: input.picks || null };
  const next = { status: "queued", stage: cp === "cp1" ? "concepts" : cp === "cp2" ? "scripts" : "deliver" };
  await db.updateTable("runs").set({ stages: JSON.stringify(stages), ...next, updated_at: new Date() }).where("id", "=", runId).execute();
  return next;
}

/** Revise one script with the user's note (revise-with-note), outside the stage loop. Cost goes on the run. */
export async function reviseScript(runId: string, scriptId: number, note: string, opts: { echo?: boolean } = {}) {
  if (!note.trim()) throw new Error("Write a note first.");
  const db = getDb();
  const row = await db.selectFrom("runs").selectAll().where("id", "=", runId).executeTakeFirstOrThrow();
  const brand = await db.selectFrom("brands").selectAll().where("id", "=", row.brand_id).executeTakeFirstOrThrow();
  const caps: Caps = { ...DEFAULT_CAPS, ...(row.caps || {}) };
  const u: any = row.usage || {};
  const meter = newMeter(caps.usdCap, { llm_usd: u.llm_usd || 0, llm_in: u.llm_in || 0, llm_out: u.llm_out || 0, tool_credits: u.tool_credits || 0, tool_calls: u.tool_calls || 0 });
  const ctx: Ctx = { run: { ...(row as any) }, brand: brand as any, caps, meter, stage: "revise", log: makeLogger(runId, () => "revise", opts.echo) };
  const r = await reviseWithNote(ctx, scriptId, note);
  await ctx.log(`script ${scriptId} revised with a note: v${r.version}, ${r.passed ? "passed" : "below the bar"}`, { note, score: r.score });
  await saveUsage(runId, meter);
  return r;
}

/** Re-run the code checks on a run's scripts (no LLM). */
export async function recheckRun(runId: string) {
  const db = getDb();
  const row = await db.selectFrom("runs").selectAll().where("id", "=", runId).executeTakeFirstOrThrow();
  const brand = await db.selectFrom("brands").selectAll().where("id", "=", row.brand_id).executeTakeFirstOrThrow();
  const caps: Caps = { ...DEFAULT_CAPS, ...(row.caps || {}) };
  const ctx: Ctx = { run: { ...(row as any) }, brand: brand as any, caps, meter: newMeter(caps.usdCap), stage: "recheck", log: makeLogger(runId, () => "recheck") };
  return recheckScripts(ctx);
}

const CADENCE_DAYS: Record<string, number> = { weekly: 7, biweekly: 14, monthly: 30 };

/** Scheduled autopilot: queue a run for every brand whose schedule is due. A brand with a run still in flight
 *  (queued, running or waiting at a checkpoint) is skipped until it finishes. Re-uses the brand's latest brief. */
export async function enqueueDueSchedules(now = new Date()): Promise<string[]> {
  const db = getDb();
  const brands = await db.selectFrom("brands").selectAll().where("schedule", "is not", null).execute();
  const queued: string[] = [];
  for (const b of brands as any[]) {
    const sch = b.schedule;
    const days = CADENCE_DAYS[sch?.cadence];
    if (!days || !sch.product_url) continue;
    if (sch.last_run_at && now.getTime() - new Date(sch.last_run_at).getTime() < days * 86400e3 - 3600e3) continue;
    const busy = await db.selectFrom("runs").select("id").where("brand_id", "=", b.id).where("status", "in", ["queued", "running", "checkpoint"]).executeTakeFirst();
    if (busy) continue;
    const prev = await db.selectFrom("runs").select("brief").where("brand_id", "=", b.id).orderBy("created_at", "desc").executeTakeFirst();
    const id = await createRun({ brandId: b.id, brandName: b.name, productUrl: sch.product_url, brief: (prev?.brief as any) || {}, mode: sch.mode === "guided" ? "guided" : "autopilot", caps: sch.lengths?.length ? { defaultLengths: sch.lengths } : {}, by: "schedule" });
    await db.updateTable("brands").set({ schedule: JSON.stringify({ ...sch, last_run_at: now.toISOString(), last_run_id: id }) }).where("id", "=", b.id).execute();
    queued.push(id);
  }
  return queued;
}
