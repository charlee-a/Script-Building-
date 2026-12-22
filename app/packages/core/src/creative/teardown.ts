// Stage 5a. Teardown. (1) Classify the opening of up to 60 competitor ads into Schwartz's sophistication buckets A-E
// and score each ad's relevance to this product, so the diagnosis weighs what prospects actually see for THIS job.
// (2) Break the winning ads and organic outliers into reusable patterns (the cross-brand library).
import { chatJSON } from "../llm";
import { pool } from "../graphed";
import { getDb } from "../db/index";
import { kb } from "../knowledge/index";
import type { Ctx } from "../research/ctx";
import { clip } from "../research/util";

const leadOf = (a: { transcript: string | null; title: string | null; body: string | null }) =>
  clip(a.transcript ? a.transcript.split(/\s+/).slice(0, 45).join(" ") : `${a.title || ""} ${a.body || ""}`, 320);

export async function teardown(c: Ctx) {
  const db = getDb();
  const d = c.run.dossier;
  const comps = await db.selectFrom("competitors").select(["id", "name", "kind"]).where("run_id", "=", c.run.id).execute();
  const nameOf = (id: any) => comps.find((x) => Number(x.id) === Number(id))?.name || "?";
  const ads = await db.selectFrom("ads").selectAll().where("run_id", "=", c.run.id).where("platform", "=", "meta").orderBy("score", "desc").execute();
  const sample = ads.filter((a) => a.transcript || a.body || a.title).slice(0, 60);

  // 1. Buckets + relevance
  const product = { product: d.product_name, one_liner: d.one_liner, category: d.category };
  const cls = await chatJSON<any>({
    meter: c.meter,
    tier: "fast",
    label: "lead-buckets",
    system: `You classify ad openings for a Schwartz sophistication diagnosis. Return only JSON.\n\n${kb([["breakthrough-advertising", ["5.2"]]])}`,
    user: `# OUR PRODUCT\n${JSON.stringify(product)}\n# COMPETITOR AD OPENINGS (i | brand | days running | variants | first words of the ad or its copy)\n${sample.map((a, i) => `${i} | ${nameOf(a.competitor_id)} | ${a.days_running}d | ${a.variants} | ${leadOf(a)}`).join("\n")}
TASK: For each ad: (1) bucket A-E of its LEAD per the table above; (2) relevance to our product's job: 2 = sells the same job to the same buyer, 1 = same buyer and a related desire, 0 = a different product or job (e.g. a brand's other product line).
Return JSON: {"ads":[{"i":0,"bucket":"A|B|C|D|E","relevance":0}]}`,
  });
  const byI = new Map<number, any>((cls.ads || []).map((x: any) => [Number(x.i), x]));
  for (const [i, a] of sample.entries()) {
    const x = byI.get(i);
    if (!x) continue;
    const bucket = /^[A-E]$/.test(String(x.bucket)) ? String(x.bucket) : null;
    const rel = [0, 1, 2].includes(Number(x.relevance)) ? Number(x.relevance) : null;
    await db.updateTable("ads").set({ lead_bucket: bucket, relevance: rel }).where("id", "=", a.id).execute();
    Object.assign(a, { lead_bucket: bucket, relevance: rel });
  }
  // Bucket weights: what prospects have actually seen = relevant ads weighted by days running (Schwartz §5.2 "mixed signals").
  const weights: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  const counts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  for (const a of sample) {
    if (!a.lead_bucket || !a.relevance) continue;
    counts[a.lead_bucket]++;
    weights[a.lead_bucket] += Math.min(a.days_running || 1, 180) * (a.relevance === 2 ? 1 : 0.4);
  }

  // 2. Pattern teardown: relevant transcribed winners + organic outliers.
  const winners = ads.filter((a) => a.transcript && (a.relevance ?? 1) >= 1).slice(0, 14);
  const outliers = await db.selectFrom("organic_posts").selectAll().where("run_id", "=", c.run.id).where("kept", "=", true).where("transcript", "is not", null).orderBy("outlier", "desc").limit(6).execute();
  const items = [
    ...winners.map((a) => ({ kind: "ad" as const, url: a.url || "", who: nameOf(a.competitor_id), days: a.days_running, outlier: null as number | null, len: a.duration_s, copy: clip(`${a.title || ""} ${a.body || ""}`, 300), transcript: clip(a.transcript, 1800) })),
    ...outliers.map((p) => ({ kind: "organic" as const, url: p.url, who: `@${p.creator} (${p.platform})`, days: null as number | null, outlier: p.outlier, len: p.duration_s, copy: clip(p.caption, 300), transcript: clip(p.transcript, 1800) })),
  ];
  // Batches of 7 keep each answer short enough to stream quickly.
  const batches: number[][] = [];
  for (let i = 0; i < items.length; i += 7) batches.push(items.slice(i, i + 7).map((_, k) => i + k));
  const sys = `You are a creative strategist tearing down proven short-form video ads and organic outliers to learn WHY they work, so new scripts can borrow structure without echoing them. You only have transcripts and captions, not the video: mark anything visual as inferred. Return only JSON.\n\n${kb([
    ["breakthrough-advertising", ["4.1", "5.2", "6.3", "7"]],
    ["story-structure", ["6"]],
    ["cashvertising", ["2.1"]],
  ])}`;
  const results = await pool(batches, 2, async (idx) => {
    const out = await chatJSON<any>({
      meter: c.meter,
      tier: "smart",
      label: "teardown",
      maxTokens: 8000,
      system: sys,
      user: `# OUR PRODUCT\n${JSON.stringify(product)}\n# ITEMS\n${idx.map((i) => { const x = items[i]; return `=== ${i} | ${x.kind} | ${x.who} | ${x.days != null ? x.days + " days running" : x.outlier + "x creator median"} | ${x.len ? Math.round(x.len) + "s" : "length ?"}\nCOPY: ${x.copy}\nTRANSCRIPT: ${x.transcript}`; }).join("\n\n")}

TASK: Tear down each item (use its number as "i").
- hook: the spoken opening line (copy it from the transcript), the frame-1 visual you infer, and on-screen text if implied.
- awareness: the level it opens at (L1-L5); bucket: A-E; techniques: which of Schwartz's seven it uses, in order; lf8: the primary Life-Force 8 drive.
- archetype: the closest story archetype from the menu, or "none (direct response)"; format: ugc_talking_head | founder | customer_testimonial | demo | vo_broll | skit | street_interview | us_vs_them | listicle | music | ai_drama | podcast_clip | other.
- beats: 3-7 beats, each {"t":"0-3s","beat":"what happens","job":"what it does for the sale"}.
- cta; why_it_works (one sentence, specific); borrow (the structural move a new ad could reuse); avoid (what would make a copy an echo ad).
Return JSON: {"items":[{"i":0,"hook":{"spoken":"","visual":"","text":""},"awareness":"L4","bucket":"A","techniques":[""],"lf8":"","archetype":"","format":"","beats":[{"t":"","beat":"","job":""}],"cta":"","why_it_works":"","borrow":"","avoid":""}]}`,
    });
    return (out.items || []).filter((x: any) => idx.includes(Number(x.i)));
  });
  const patterns: any[] = results.flat().sort((a, b) => Number(a.i) - Number(b.i));
  const rows = patterns.map((x: any) => {
    const it = items[Number(x.i)];
    return {
      run_id: c.run.id, brand_id: c.brand.id, niche: String(d.category || "unknown"), source_type: it.kind, source_url: it.url, advertiser: it.who,
      days_running: it.days, outlier: it.outlier, format: x.format ? String(x.format) : null, length_s: it.len ?? null, data: JSON.stringify(x),
    };
  });
  if (rows.length) await db.insertInto("patterns").values(rows).execute();
  return { classified: byI.size, relevant: sample.filter((a) => (a.relevance || 0) >= 1).length, off_topic: sample.filter((a) => a.relevance === 0).length, bucket_counts: counts, bucket_weights: Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, Math.round(v)])), patterns: patterns.length };
}
