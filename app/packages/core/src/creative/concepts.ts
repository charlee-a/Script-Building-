// Stage 7. Concepts -> CHECKPOINT 2. About 10 concepts spread across formats, each grounded in the diagnosis and the
// research, with 3 hooks; then a judge scores each against a rubric built from the three QA checklists.
import { chatJSON } from "../llm";
import { getDb } from "../db/index";
import { kb, preamble } from "../knowledge/index";
import type { Ctx } from "../research/ctx";
import { clip } from "../research/util";
import { cleanRefs, evidencePack, productBlock } from "./diagnosis";

export const FORMATS = [
  "ugc_talking_head", "vo_broll", "skit", "founder", "street_interview", "us_vs_them", "listicle", "ai_drama", "music", "customer_testimonial", "demo", "podcast_clip",
];

export const RUBRIC = {
  desire_fit: "Channels the ONE dominant desire (or a named splinter) in the buyer's words; never tries to create a want.",
  awareness_sophistication_fit: "The opening starts where the target audience's awareness requires, and the claim is stated the way the sophistication stage requires (matrix cell).",
  belief: "Belief is earned: the mechanism, proof and main objection are handled at the right depth, with real (not invented) proof.",
  story: "A customer protagonist with a goal and stakes, a real crisis before the product helps, and a climax where the customer acts differently.",
  originality: "Not an echo of any competitor ad; uses unclaimed territory or a fresh angle; would fall apart with another brand's name on it.",
  format_fit: "The format is native for this audience and not yet saturated by competitors, and it is producible.",
  evidence: "Built on the research: borrows proven structure from cited winners/outliers and uses the customer's own words.",
};

export function diagnosisBrief(diag: any) {
  const w = diag?.worksheet || {};
  return `# DIAGNOSIS (approved at checkpoint 1)\n${JSON.stringify({
    dominant_desire: w.dominant_desire, splinters: w.splinters, central_claim: w.central_claim, summarizing_trait: w.summarizing_trait, audiences: w.audiences,
    sophistication: w.sophistication, unclaimed_territory: w.unclaimed_territory, mechanism: w.mechanism, primary_image: w.primary_image, roles: w.roles,
    beliefs_to_build_on: w.beliefs_to_build_on, objections: w.objections, proof_inventory: w.proof_inventory, matrix_cells: w.matrix_cells,
    opening_candidates: (w.opening_candidates || []).slice(0, 12), technique_sequence: w.technique_sequence, formats: w.formats, lengths: w.lengths, lf8: diag?.lf8, needs_client_data: diag?.needs_client_data,
  })}`;
}

export async function concepts(c: Ctx) {
  const db = getDb();
  if (!c.run.diagnosis) throw new Error("No diagnosis: run the diagnosis stage first");
  const ev = await evidencePack(c);
  const n = c.caps.concepts;
  const notes = c.run.stages?.cp1?.notes;
  // the cross-brand pattern library: winners from other runs in the same niche
  const library = await db.selectFrom("patterns").select(["advertiser", "source_type", "format", "data"]).where("niche", "=", String(c.run.dossier?.category || "")).where("run_id", "!=", c.run.id).orderBy("id", "desc").limit(15).execute();

  const ask = (count: number, first: number, formatHint: string, avoid: any[]) => chatJSON<any>({
    meter: c.meter,
    tier: "smart",
    label: "concepts",
    maxTokens: 14000,
    system: `You are the creative director at a performance-creative agency. You turn an approved Schwartz diagnosis into ad concepts for short-form video (Meta, TikTok, YouTube). Strategy comes from Schwartz; Alderson's story structure is the backbone; Cashvertising is the psychology layer. Never invent facts, numbers or testimonials; dramatizations must be labelled as such. Return only JSON.\n\n${preamble("story-structure")}\n\n${kb([
      ["breakthrough-advertising", ["4.2", "4.3", "6.2", "6.4", "7.4", "7.6", "7.7"]],
      ["story-structure", ["3.2", "3.7", "3.8", "5.2", "5.3", "6"]],
      ["story-prompts", ["2", "8", "9", "11"]],
      ["cashvertising", ["5"]],
    ])}`,
    user: `${productBlock(c)}\n\n${diagnosisBrief(c.run.diagnosis)}\n\n${ev.text}
${library.length ? `\n# PATTERN LIBRARY (winners from other brands in this niche)\n${library.map((p) => { const x: any = p.data; return `- ${p.advertiser} | ${p.format} | hook: "${clip(x.hook?.spoken, 100)}" | borrow: ${x.borrow}`; }).join("\n")}` : ""}
${notes ? `\n# NOTES FROM THE USER AT CHECKPOINT 1 (these override the diagnosis where they conflict)\n${notes}` : ""}
${c.run.brief?.angles_tried?.length ? `\n# ANGLES ALREADY TRIED (don't repeat)\n${JSON.stringify(c.run.brief.angles_tried)}` : ""}

TASK: Write ${count} distinct ad concepts, numbered from ${first}.
- Formats for this batch: ${formatHint} (one concept each where it can honestly fit this buyer; otherwise swap in another from ${FORMATS.join(", ")} or a format the research shows working, and name it).${avoid.length ? `\n- Other concepts already exist; do NOT repeat their angle, hook or story: ${JSON.stringify(avoid)}` : ""}
- Spread them across the audiences and matrix cells in the diagnosis (cold first). Each concept leads with ONE desire, one angle, one central claim.
- Each must handle a real objection from the diagnosis, use only real proof (cite it), and borrow structure (not words) from cited winners or outliers (inspiration: P/A/O ids).
- The customer is the protagonist; the product is the catalyst; the crisis comes before the product helps.
- Wait for the second idea: discard the obvious first concept for each format.
- hooks: 3 per concept, each one thought across spoken line (<=10 words), frame-1 visual and on-screen text (<=8 words), tagged with a §6.4 pattern number.
- Be concise: story 60 words or fewer; every other text field 25 words or fewer.
Return JSON: {"concepts":[{"title":"","format":"","audience":"","awareness":"L4","matrix_cell":"L4 x S3","sophistication_strategy":"","desire":"","angle":"","central_claim":"","archetype":"","lf8":"","protagonist":{"who":"","goal":"","flaw":"","stakes":""},"antagonist":{"external":"","internal":""},"story":"3-4 sentences","crisis":"","climax":"","theme":"","mechanism_use":"","objection_handled":"","proof":[""],"inspiration":[""],"hooks":[{"spoken":"","visual":"","on_screen":"","pattern":0}],"recommended_lengths":[30],"why_it_wins":"","risks":""}]}`,
  });

  const half = Math.ceil(n / 2);
  const first = await ask(half, 1, "demo (live call), customer_testimonial, skit, ugc_talking_head, ai_drama", []);
  const a: any[] = (first.concepts || []).slice(0, half);
  const second = await ask(n - half, half + 1, "founder, street_interview, us_vs_them, music, listicle or vo_broll", a.map((x) => ({ title: x.title, format: x.format, angle: x.angle })));
  const out = { concepts: [...a, ...(second.concepts || [])] };
  const list: any[] = (out.concepts || []).slice(0, n);
  const dropped = cleanRefs(list.map((x) => ({ evidence: x.inspiration })), ev.ids); // count only; inspiration kept as written below
  for (const x of list) x.inspiration = (x.inspiration || []).filter((r: any) => ev.ids.has(String(r).trim()));

  // Judge
  const j = await chatJSON<any>({
    meter: c.meter,
    tier: "smart",
    label: "concept-judge",
    system: `You are a demanding creative strategy judge. Score ad concepts 1-5 per criterion, strictly (5 = would beat the market's best current ad). Return only JSON.\n\n${kb([["breakthrough-advertising", ["11"]], ["story-structure", ["5.2"]]])}`,
    user: `${diagnosisBrief(c.run.diagnosis)}\n# RUBRIC\n${Object.entries(RUBRIC).map(([k, v]) => `- ${k}: ${v}`).join("\n")}\n# CONCEPTS\n${list.map((x, i) => `=== ${i + 1}\n${JSON.stringify(x)}`).join("\n")}
TASK: Score every concept on every criterion, name its biggest weakness, and give one concrete fix.
Return JSON: {"scores":[{"n":1,"desire_fit":0,"awareness_sophistication_fit":0,"belief":0,"story":0,"originality":0,"format_fit":0,"evidence":0,"weakness":"","fix":""}]}`,
  });
  const scores = new Map<number, any>((j.scores || []).map((s: any) => [Number(s.n), s]));
  const rows = list.map((x, i) => {
    const s = scores.get(i + 1) || {};
    const total = Object.keys(RUBRIC).reduce((a, k) => a + (Number(s[k]) || 0), 0);
    return { run_id: c.run.id, n: i + 1, data: JSON.stringify(x), judge: JSON.stringify(s), total, chosen: false, lengths: JSON.stringify(x.recommended_lengths || c.caps.defaultLengths) };
  });
  if (rows.length) await db.insertInto("concepts").values(rows).execute();
  return {
    concepts: rows.length, formats: [...new Set(list.map((x) => x.format))], refs_dropped: dropped,
    ranked: rows.sort((a, b) => b.total - a.total).map((r) => `${r.n}. ${JSON.parse(r.data).title} (${JSON.parse(r.data).format}) ${r.total}/35`),
  };
}

/** Autopilot pick: best-scoring concept per format first, then by score, up to n. */
export async function autoPick(runId: string, n: number, lengths: number[]) {
  const db = getDb();
  const rows = await db.selectFrom("concepts").selectAll().where("run_id", "=", runId).orderBy("total", "desc").execute();
  const picked: any[] = [];
  const formats = new Set<string>();
  for (const r of rows) if (picked.length < n && !formats.has((r.data as any).format)) { picked.push(r); formats.add((r.data as any).format); }
  for (const r of rows) if (picked.length < n && !picked.includes(r)) picked.push(r);
  for (const r of picked) {
    const rec: number[] = (r.data as any).recommended_lengths || [];
    await db.updateTable("concepts").set({ chosen: true, lengths: JSON.stringify(lengths.length ? lengths : rec.length ? rec.slice(0, 1) : [30]) }).where("id", "=", r.id).execute();
  }
  return picked.map((r) => r.n);
}
