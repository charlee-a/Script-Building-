// Markdown summary of a run's research (stages 0-4). Used by the CLI now and the checkpoint-1 page later.
import { getDb } from "../db/index";
import { clip } from "./util";

export async function researchReport(runId: string): Promise<string> {
  const db = getDb();
  const run = await db.selectFrom("runs").selectAll().where("id", "=", runId).executeTakeFirstOrThrow();
  const brand = await db.selectFrom("brands").selectAll().where("id", "=", run.brand_id).executeTakeFirstOrThrow();
  const comps = await db.selectFrom("competitors").selectAll().where("run_id", "=", runId).orderBy("rank").execute();
  const ads = await db.selectFrom("ads").selectAll().where("run_id", "=", runId).orderBy("score", "desc").execute();
  const posts = await db.selectFrom("organic_posts").selectAll().where("run_id", "=", runId).where("kept", "=", true).orderBy("outlier", "desc").execute();
  const quotes = await db.selectFrom("voc_quotes").selectAll().where("run_id", "=", runId).orderBy("intensity", "desc").orderBy("id").execute();
  const d: any = run.dossier || {};
  const u: any = run.usage || {};
  const name = (id: any) => comps.find((x) => Number(x.id) === Number(id))?.name || "?";
  const L: string[] = [];
  L.push(`# Research: ${brand.name} · run ${run.id}`, "", `${run.product_url} · status **${run.status}** · stage ${run.stage} · cost $${(u.total_usd ?? 0).toFixed?.(2) ?? u.total_usd} (LLM $${(u.llm_usd || 0).toFixed(2)}, tools ${(u.tool_credits || 0).toFixed(1)} credits in ${u.tool_calls || 0} calls)`, "");
  for (const [s, st] of Object.entries<any>(run.stages || {})) L.push(`- **${s}**: ${st.status}${st.seconds != null ? ` in ${st.seconds}s` : ""}${st.error ? ` · ${st.error}` : ""}`);
  L.push("", "## 0. Product dossier", "", `**${d.product_name || ""}**: ${d.one_liner || ""}`, "", `Category: ${d.category || ""}`, "", d.how_it_works || "");
  if (d.performances?.length) L.push("", "**Performances**", ...d.performances.map((p: any) => `- ${p.feature} → ${p.result}`));
  if (d.claims?.length) L.push("", "**Claims on the site (verified word for word)**", ...d.claims.map((c: any) => `- [${c.kind}] "${c.quote}" (${c.source_url})`));
  if (d.offer) L.push("", `**Offer**: ${Object.entries(d.offer).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" · ") || "not stated"}`);
  if (d.icp?.length) L.push("", "**Buyers**", ...d.icp.map((i: any) => `- ${i.who}: ${i.situation} (their words: ${(i.their_words || []).join("; ")})`));
  if (d.end_customer) L.push(`- End customer: ${typeof d.end_customer === "string" ? d.end_customer : JSON.stringify(d.end_customer)}`);
  if (d.unknowns?.length) L.push("", "**Unknowns**", ...d.unknowns.map((x: string) => `- ${x}`));
  L.push("", "## 1. Competitors", "", "| # | Name | Kind | Mined | Meta page | Why |", "|---|---|---|---|---|---|");
  for (const x of comps) L.push(`| ${x.rank ?? ""} | ${x.name} | ${x.kind} | ${x.selected ? "yes" : "no"} | ${x.meta_page_name || "—"} | ${clip(x.why, 90)} |`);
  L.push("", "## 2. Competitor ads", "");
  const by = new Map<string, any[]>();
  for (const a of ads) { const k = name(a.competitor_id); by.set(k, [...(by.get(k) || []), a]); }
  L.push("| Brand | Ads | Winners (30d+) | Strong (60d+) | Longest |", "|---|---|---|---|---|");
  for (const [k, list] of by) L.push(`| ${k} | ${list.length} | ${list.filter((a) => a.tier).length} | ${list.filter((a) => a.tier === "strong").length} | ${Math.max(0, ...list.map((a) => a.days_running || 0))}d |`);
  const top = ads.filter((a) => a.tier && a.transcript).slice(0, 15);
  if (top.length) L.push("", "**Top winning ads (transcribed)**");
  for (const a of top) L.push("", `- **${name(a.competitor_id)}** · ${a.days_running}d · ${a.variants} variants · score ${a.score} · [ad](${a.url})`, `  > ${clip(a.transcript, 420)}`);
  L.push("", "## 3. Organic outliers", "");
  if (!posts.length) L.push("None at the threshold.");
  for (const p of posts.slice(0, 12)) L.push(`- ${p.platform} @${p.creator} · **${p.outlier}×** median (${p.views} views vs ${Math.round(p.creator_median || 0)}) · [post](${p.url}) · ${clip(p.caption, 100)}${p.transcript ? `\n  > ${clip(p.transcript, 300)}` : ""}`);
  L.push("", "## 4. Voice of customer", "", `${quotes.length} verbatim quotes.`, "");
  for (const q of quotes.slice(0, 25)) L.push(`- (${q.intensity}) "${q.quote}" · ${q.speaker} · ${q.source_type} · ${(q.tags as any[]).join(", ")} · [source](${q.source_url})`);
  return L.join("\n");
}
