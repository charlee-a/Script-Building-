// Stage 5b. The Schwartz diagnosis (worksheet, BA §9) with the LF8 ladder and a research summary -> CHECKPOINT 1.
// Every point cites evidence ids (quotes Qnnn, ads A<id>, patterns P<n>, outliers O<n>); unknown ids are dropped in code.
import { chatJSON } from "../llm";
import { getDb } from "../db/index";
import { kb, preamble } from "../knowledge/index";
import type { Ctx } from "../research/ctx";
import { clip } from "../research/util";

export async function evidencePack(c: Ctx) {
  const db = getDb();
  const runId = c.run.id;
  const comps = await db.selectFrom("competitors").selectAll().where("run_id", "=", runId).orderBy("rank").execute();
  const nameOf = (id: any) => comps.find((x) => Number(x.id) === Number(id))?.name || "?";
  const ads = await db.selectFrom("ads").selectAll().where("run_id", "=", runId).where("platform", "=", "meta").orderBy("score", "desc").execute();
  const patterns = await db.selectFrom("patterns").selectAll().where("run_id", "=", runId).orderBy("id").execute();
  const outliers = await db.selectFrom("organic_posts").selectAll().where("run_id", "=", runId).where("kept", "=", true).orderBy("outlier", "desc").limit(8).execute();
  const quotes = await db.selectFrom("voc_quotes").selectAll().where("run_id", "=", runId).orderBy("intensity", "desc").orderBy("id").limit(50).execute();
  const qid = (id: string) => id.slice(id.lastIndexOf("-") + 1); // <run>-Q001 -> Q001

  const brandStats = new Map<string, { ads: number; relevant: number; winners: number; longest: number }>();
  for (const a of ads) {
    const k = nameOf(a.competitor_id);
    const s = brandStats.get(k) || { ads: 0, relevant: 0, winners: 0, longest: 0 };
    s.ads++;
    if ((a.relevance ?? 1) >= 1) s.relevant++;
    if (a.tier && (a.relevance ?? 1) >= 1) s.winners++;
    s.longest = Math.max(s.longest, (a.relevance ?? 1) >= 1 ? a.days_running || 0 : 0);
    brandStats.set(k, s);
  }
  const leads = ads.filter((a) => a.lead_bucket && (a.relevance ?? 0) >= 1).slice(0, 24);
  const text = [
    `# COMPETITORS (self first)\n${comps.filter((x) => x.selected).map((x) => `- ${x.name} [${x.kind}]: ${x.why || ""}`).join("\n")}\nNot mined: ${comps.filter((x) => !x.selected).map((x) => `${x.name} (${x.kind})`).join(", ")}`,
    `# ACTIVE META ADS PER BRAND (relevant = sells this product's job)\n${[...brandStats].map(([k, s]) => `- ${k}: ${s.ads} active, ${s.relevant} relevant, ${s.winners} relevant winners (30d+), longest relevant ${s.longest}d`).join("\n")}`,
    `# LEAD BUCKETS OF RELEVANT ADS (id | brand | days | variants | bucket | opening)\n${leads.map((a) => `A${a.id} | ${nameOf(a.competitor_id)} | ${a.days_running}d | ${a.variants} | ${a.lead_bucket} | ${clip(a.transcript ? a.transcript.split(/\s+/).slice(0, 30).join(" ") : `${a.title || ""} ${a.body || ""}`, 200)}`).join("\n")}\nBucket weights (relevant ads, weighted by days running): ${JSON.stringify(c.run.stages?.teardown?.summary?.bucket_weights || {})}`,
    `# TEARDOWNS OF WINNERS AND OUTLIERS\n${patterns.map((p, i) => { const x: any = p.data; return `P${i + 1} | ${p.source_type} | ${p.advertiser} | ${p.days_running != null ? p.days_running + "d" : p.outlier + "x"} | ${x.format} | ${x.awareness}/${x.bucket} | hook: "${clip(x.hook?.spoken, 120)}" | why: ${x.why_it_works} | borrow: ${x.borrow}`; }).join("\n")}`,
    `# ORGANIC OUTLIERS\n${outliers.map((p, i) => `O${i + 1} | ${p.platform} @${p.creator} | ${p.outlier}x median (${p.views} views) | ${clip(p.caption, 120)} | ${clip(p.transcript, 240)}`).join("\n")}`,
    `# VOICE OF CUSTOMER (verbatim; id | speaker | source | tags | quote)\n${quotes.map((q) => `${qid(q.id)} | ${q.speaker} | ${q.source_type} | ${(q.tags as any[]).join(",")} | "${q.quote}"`).join("\n")}`,
  ].join("\n\n");
  const ids = new Set<string>([...quotes.map((q) => qid(q.id)), ...leads.map((a) => `A${a.id}`), ...ads.map((a) => `A${a.id}`), ...patterns.map((_, i) => `P${i + 1}`), ...outliers.map((_, i) => `O${i + 1}`)]);
  return { text, ids };
}

export function productBlock(c: Ctx) {
  const d = c.run.dossier;
  return `# PRODUCT DOSSIER (claims are word for word from the brand's site: on-site, not independently substantiated)\n${JSON.stringify({
    product: d.product_name, one_liner: d.one_liner, category: d.category, how_it_works: d.how_it_works, performances: d.performances?.map((p: any) => `${p.feature} -> ${p.result}`),
    claims: d.claims?.map((x: any) => `[${x.kind}] ${x.quote}`), offer: d.offer, buyers: d.icp, end_customer: d.end_customer, cant_claim: d.cant_claim, unknowns: d.unknowns,
  })}\n# BRAND PROFILE (agency notes)\n${JSON.stringify(c.brand.profile || {})}\n# BRIEF\n${JSON.stringify(c.run.brief || {})}`;
}

/** Drops cited ids that don't exist; returns how many were dropped. */
export function cleanRefs(obj: any, ids: Set<string>): number {
  let dropped = 0;
  const walk = (o: any) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if ((k === "evidence" || k === "refs") && Array.isArray(v)) {
        const keep = v.filter((r: any) => ids.has(String(r).trim()));
        dropped += v.length - keep.length;
        (o as any)[k] = keep;
      } else walk(v);
    }
  };
  walk(obj);
  return dropped;
}

export async function diagnosis(c: Ctx) {
  const ev = await evidencePack(c);
  const out = await chatJSON<any>({
    meter: c.meter,
    tier: "smart",
    label: "diagnosis",
    maxTokens: 20000,
    system: `You are the strategy lead at a performance-creative agency. Diagnose this market with Eugene Schwartz's method exactly as written below, using only the evidence given. Never invent facts, numbers or testimonials; write "UNKNOWN: needs client input" instead. Cite evidence ids (Q.., A.., P.., O..) for every judgement. Return only JSON.\n\n${preamble("breakthrough-advertising")}\n\n${kb([
      ["breakthrough-advertising", ["1", "2", "3", "4", "5", "6.2", "6.4", "9", "11"]],
      ["cashvertising", ["1", "2"]],
    ])}`,
    user: `${productBlock(c)}\n\n${ev.text}

TASK: Fill the Schwartz Diagnostic Worksheet (§9) for this product, plus the LF8 ladder (Cashvertising §2.3) and a short research summary for the client.
- Score each candidate desire on urgency / staying power / scope (1-5) with a trend, and pick ONE dominant desire in the buyer's words.
- Diagnose awareness PER AUDIENCE (cold broad, warm/interest, retargeting), each with the §4.1 question that decided it.
- Sophistication: use the bucket weights and leads above with the §5.2 decision rule; say which rule fired. Note any splinter sitting at a lower stage.
- Mechanism: only what the product really does (from the dossier); say what substantiation exists and what is missing.
- Objections: include what the voice-of-customer shows (cite quotes), each with its Redefinition or Concentration answer.
- Proof inventory: mark each item verified (third-party evidence like a review we hold) or unverified (on-site only / needs client data).
- Opening candidates: 10+ spoken hooks for the main matrix cell, each tagged with a §6.4 pattern number; visual and on-screen text for the top 3. No echo of competitor hooks.
- research_summary: 6-10 points a client would want to know, each with evidence ids.\n- Be concise: every text field 30 words or fewer; lists as short as the evidence allows.
Return JSON:
{"worksheet":{"product_offer":"","performances":[""],"candidate_desires":[{"desire":"","urgency":0,"staying_power":0,"scope":0,"trend":"rising|stable|fading","evidence":[""]}],"dominant_desire":{"desire":"","why":""},"splinters":[{"who":"","reason":"","mechanism_needed":""}],"central_claim":"","summarizing_trait":"","audiences":[{"audience":"cold broad","awareness":"L4","deciding_question":"","why":"","evidence":[""]}],"competitor_sample":"","lead_buckets":{"counts":{},"representative":[{"bucket":"","lead":"","ref":""}]},"sophistication":{"stage":"S3","rule":"","why":"","evidence":[""]},"unclaimed_territory":[""],"mechanism":{"name":"","description":"","causal_chain":[""],"substantiation":"","missing":"","depth":"name|describe|feature"},"primary_image":{"image":"","valence":"favorable|neutral|negative"},"roles":{"character":"","achievement":"","bridge":""},"beliefs_to_build_on":["","",""],"objections":[{"objection":"","type":"hard|unimportant|expensive|they_all_say_that|other","answer":"","technique":"redefinition|concentration|other","evidence":[""]}],"proof_inventory":[{"item":"","verified":false,"source":""}],"matrix_cells":[{"audience":"","cell":"L4 x S3","opening_type":""}],"opening_candidates":[{"line":"","pattern":0,"cell":"","visual":"","on_screen":""}],"technique_sequence":[""],"formats":[{"format":"","why":""}],"lengths":[{"audience":"","length_s":30,"why":""}]},"lf8":{"primary":"","secondary":"","ladder":"","mental_movie":""},"research_summary":[{"point":"","evidence":[""]}],"needs_client_data":[""]}`,
  });
  const dropped = cleanRefs(out, ev.ids);
  await getDb().updateTable("runs").set({ diagnosis: JSON.stringify(out) }).where("id", "=", c.run.id).execute();
  c.run.diagnosis = out;
  const w = out.worksheet || {};
  return { dominant_desire: w.dominant_desire?.desire, sophistication: w.sophistication?.stage, audiences: (w.audiences || []).map((a: any) => `${a.audience}: ${a.awareness}`), refs_dropped: dropped };
}
