// The run as Markdown: research (stages 0-4), then each checkpoint's page: the diagnosis (1), the scored concepts (2),
// the scripts with QA (3). Plus one .txt per script.
import { getDb } from "../db/index";
import { researchReport } from "../research/report";
import { clip } from "../research/util";
import { RUBRIC } from "./concepts";
import { scriptText } from "./scripts";

const refs = (xs: any) => (Array.isArray(xs) && xs.length ? ` [${xs.join(", ")}]` : "");

export function diagnosisMarkdown(diag: any): string {
  if (!diag) return "";
  const w = diag.worksheet || {};
  const L: string[] = ["## 5. Diagnosis (checkpoint 1)", ""];
  if (diag.research_summary?.length) L.push("**Research summary**", ...diag.research_summary.map((p: any) => `- ${p.point}${refs(p.evidence)}`), "");
  L.push(`**Dominant desire:** ${w.dominant_desire?.desire || ""}. ${w.dominant_desire?.why || ""}`, "");
  if (w.candidate_desires?.length) {
    L.push("| Candidate desire | Urgency | Staying power | Scope | Trend |", "|---|---|---|---|---|");
    for (const x of w.candidate_desires) L.push(`| ${x.desire}${refs(x.evidence)} | ${x.urgency} | ${x.staying_power} | ${x.scope} | ${x.trend} |`);
    L.push("");
  }
  if (w.splinters?.length) L.push("**Splinters**", ...w.splinters.map((s: any) => `- ${s.who}: ${s.reason} (needs: ${s.mechanism_needed})`), "");
  L.push(`**Central claim:** ${w.central_claim || ""}`, `**Summarizing trait:** ${w.summarizing_trait || ""}`, "");
  if (w.audiences?.length) L.push("**Awareness by audience**", ...w.audiences.map((a: any) => `- ${a.audience}: **${a.awareness}** (${a.deciding_question || ""}) ${a.why || ""}${refs(a.evidence)}`), "");
  if (w.sophistication) L.push(`**Sophistication: ${w.sophistication.stage}.** ${w.sophistication.rule || ""} ${w.sophistication.why || ""}${refs(w.sophistication.evidence)}`, "");
  if (w.lead_buckets?.representative?.length) L.push(`Lead buckets: ${JSON.stringify(w.lead_buckets.counts || {})}`, ...w.lead_buckets.representative.map((r: any) => `- ${r.bucket}: "${r.lead}" ${r.ref ? `(${r.ref})` : ""}`), "");
  if (w.unclaimed_territory?.length) L.push("**Unclaimed territory**", ...w.unclaimed_territory.map((x: string) => `- ${x}`), "");
  if (w.mechanism) L.push(`**Mechanism: ${w.mechanism.name}** (${w.mechanism.depth}). ${w.mechanism.description} Chain: ${(w.mechanism.causal_chain || []).join(" → ")}. Substantiation: ${w.mechanism.substantiation}. Missing: ${w.mechanism.missing}`, "");
  if (w.primary_image) L.push(`**Primary image:** ${w.primary_image.image} (${w.primary_image.valence}) · **Roles:** ${w.roles?.character} / ${w.roles?.achievement}; bridge: ${w.roles?.bridge}`, "");
  if (w.beliefs_to_build_on?.length) L.push("**Beliefs to build on**", ...w.beliefs_to_build_on.map((x: string) => `- ${x}`), "");
  if (w.objections?.length) L.push("**Objections**", ...w.objections.map((o: any) => `- ${o.objection} (${o.type}) → ${o.technique}: ${o.answer}${refs(o.evidence)}`), "");
  if (w.proof_inventory?.length) L.push("**Proof inventory**", ...w.proof_inventory.map((p: any) => `- ${p.verified ? "✓" : "✗ unverified"} ${p.item} (${p.source})`), "");
  if (w.matrix_cells?.length) L.push("**Matrix cells**", ...w.matrix_cells.map((m: any) => `- ${m.audience}: ${m.cell} → ${m.opening_type}`), "");
  if (w.opening_candidates?.length) L.push("**Opening candidates**", ...w.opening_candidates.map((o: any) => `- "${o.line}" (pattern ${o.pattern}, ${o.cell})${o.visual ? ` · visual: ${o.visual} · on screen: ${o.on_screen}` : ""}`), "");
  if (w.technique_sequence?.length) L.push(`**Technique sequence:** ${w.technique_sequence.join(" → ")}`, "");
  if (w.formats?.length) L.push("**Formats**", ...w.formats.map((f: any) => `- ${f.format}: ${f.why}`), "");
  if (w.lengths?.length) L.push("**Lengths**", ...w.lengths.map((f: any) => `- ${f.audience}: ${f.length_s}s, ${f.why}`), "");
  if (diag.lf8) L.push(`**LF8:** ${diag.lf8.primary} (secondary ${diag.lf8.secondary}). Ladder: ${diag.lf8.ladder}. Mental movie: ${diag.lf8.mental_movie}`, "");
  if (diag.needs_client_data?.length) L.push("**Needs client data**", ...diag.needs_client_data.map((x: string) => `- ${x}`), "");
  return L.join("\n");
}

export async function runReport(runId: string): Promise<string> {
  const db = getDb();
  const run = await db.selectFrom("runs").selectAll().where("id", "=", runId).executeTakeFirstOrThrow();
  const L: string[] = [await researchReport(runId), ""];
  const pats = await db.selectFrom("patterns").selectAll().where("run_id", "=", runId).orderBy("id").execute();
  if (pats.length) {
    const td: any = (run.stages as any)?.teardown?.summary || {};
    L.push("## Teardown", "", `Relevant ads: ${td.relevant}, off-topic: ${td.off_topic}. Lead buckets (count): ${JSON.stringify(td.bucket_counts || {})}; weighted by days running: ${JSON.stringify(td.bucket_weights || {})}.`, "");
    pats.forEach((p, i) => { const x: any = p.data; L.push(`- **P${i + 1}** ${p.advertiser} · ${x.format} · ${x.awareness}/${x.bucket} · ${x.archetype} · hook "${clip(x.hook?.spoken, 110)}" · why: ${x.why_it_works} · borrow: ${x.borrow} · [source](${p.source_url})`); });
    L.push("");
  }
  L.push(diagnosisMarkdown(run.diagnosis));
  const cs = await db.selectFrom("concepts").selectAll().where("run_id", "=", runId).orderBy("total", "desc").execute();
  if (cs.length) {
    L.push("## 6. Concepts (checkpoint 2)", "", `Rubric (1-5 each, /35): ${Object.keys(RUBRIC).join(", ")}.`, "");
    for (const c of cs) {
      const x: any = c.data, j: any = c.judge || {};
      L.push(`### ${c.n}. ${x.title} · ${x.format} · **${c.total}/35**${c.chosen ? ` · ✅ chosen (${(c.lengths as any[] || []).join(", ")}s)` : ""}`);
      L.push(`${x.audience} · ${x.matrix_cell} · ${x.archetype} · LF8 ${x.lf8}`, "", `**Angle:** ${x.angle}`, "", `**Story:** ${x.story}`, "", `Crisis: ${x.crisis} · Climax: ${x.climax} · Theme: ${x.theme}`, "", `Objection handled: ${x.objection_handled} · Proof: ${(x.proof || []).join("; ")} · Inspiration: ${(x.inspiration || []).join(", ") || "none"}`, "");
      for (const h of x.hooks || []) L.push(`- Hook: "${h.spoken}" · visual: ${h.visual} · on screen: ${h.on_screen} (pattern ${h.pattern})`);
      L.push("", `Scores: ${Object.keys(RUBRIC).map((k) => `${k} ${j[k] ?? "?"}`).join(" · ")}. Weakness: ${j.weakness || ""}. Fix: ${j.fix || ""}`, "");
    }
  }
  const ss = await db.selectFrom("scripts").selectAll().where("run_id", "=", runId).orderBy("id").execute();
  if (ss.length) {
    L.push("## 7. Scripts (checkpoint 3)", "");
    for (const s of ss) {
      const c = cs.find((k) => Number(k.id) === Number(s.concept_id));
      const brand = await db.selectFrom("brands").select("name").where("id", "=", run.brand_id).executeTakeFirst();
      L.push("```text", scriptText(s as any, c?.data || {}, brand?.name || ""), "```", "");
    }
  }
  return L.join("\n");
}

/** One .txt per script: file name and text. */
export async function scriptFiles(runId: string): Promise<{ name: string; text: string }[]> {
  const db = getDb();
  const run = await db.selectFrom("runs").innerJoin("brands", "brands.id", "runs.brand_id").select(["brands.name as brand"]).where("runs.id", "=", runId).executeTakeFirstOrThrow();
  const cs = await db.selectFrom("concepts").selectAll().where("run_id", "=", runId).execute();
  const ss = await db.selectFrom("scripts").selectAll().where("run_id", "=", runId).orderBy("id").execute();
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return ss.map((s) => {
    const c: any = cs.find((k) => Number(k.id) === Number(s.concept_id))?.data || {};
    return { name: `${slug(run.brand)}-${slug(c.title || "script")}-${s.length_s}s-v${s.version}.txt`, text: scriptText(s as any, c, run.brand) };
  });
}
