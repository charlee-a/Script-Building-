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

export const RESEARCH_STAGES = ["intake", "competitors", "ads", "organic", "voc"] as const;
export type StageName = (typeof RESEARCH_STAGES)[number];

const STAGE_FN: Record<StageName, (c: Ctx) => Promise<any>> = {
  intake,
  competitors: discoverCompetitors,
  ads: mineAds,
  organic,
  voc,
};

/** Rows a stage writes, deleted before it is (re-)run so a retry never duplicates evidence. */
async function cleanStage(runId: string, stage: StageName) {
  const db = getDb();
  if (stage === "competitors") await db.deleteFrom("competitors").where("run_id", "=", runId).execute();
  if (stage === "ads") await db.deleteFrom("ads").where("run_id", "=", runId).execute();
  if (stage === "organic") await db.deleteFrom("organic_posts").where("run_id", "=", runId).execute();
  if (stage === "voc") await db.deleteFrom("voc_quotes").where("run_id", "=", runId).execute();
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

export async function createRun(input: { brandName: string; productUrl: string; brief?: Brief; mode?: "guided" | "autopilot"; caps?: Partial<Caps>; by?: string | null }): Promise<string> {
  const url = new URL(input.productUrl.trim());
  const brandId = await upsertBrand({ name: input.brandName.trim(), domain: url.hostname.replace(/^www\./, "") });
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

/** Runs every research stage that isn't done yet. The caller must hold the lease (claimRun) or own the run (CLI). */
export async function runResearch(runId: string, owner: string, opts: { echo?: boolean; only?: StageName[] } = {}): Promise<void> {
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
  const ctx: Ctx = { run, brand: brand as any, caps, meter, stage, log };

  const persist = async (patch: Record<string, any> = {}) => {
    await db.updateTable("runs").set({ stages: JSON.stringify(stages), stage, updated_at: new Date(), ...patch }).where("id", "=", runId).execute();
    await saveUsage(runId, meter);
  };

  for (const s of RESEARCH_STAGES) {
    if (opts.only && !opts.only.includes(s)) continue;
    if (stages[s]?.status === "done" && !opts.only) continue;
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
  // Research is done. Stage 5 (diagnosis, checkpoint 1) is not built yet, so the run pauses here.
  stage = "diagnosis";
  await persist({ status: "paused", lease_owner: null, lease_until: null });
}
