// Stage 10. Delivery: what a finished run hands to the outside world.
//  - the client brief (Markdown; the dashboard's /runs/<id>/brief page renders it, and it is the Google Doc's body)
//  - a Google Doc of the brief, through the account's Graphed `googledocs` connection (skipped, with a reason, until connected)
//  - one production handoff package per script: the best-fitting locked Graphed video style and a ready-to-paste
//    Claude Code command, or a general production brief when no style fits
import { getDb } from "../db/index";
import { graphed } from "../graphed";
import { chatJSON, checkCap, type Meter } from "../llm";
import type { Ctx } from "../research/ctx";
import { scriptText } from "../creative/scripts";
import { STYLES, styleBySlug, LIVE_DEMO, FOOD_BUSINESS } from "./styles";
import { newMeter } from "../llm";
import { makeLogger } from "../research/ctx";

const GDOC_TOOL = "googledocs:GOOGLEDOCS_CREATE_DOCUMENT_MARKDOWN";
const cell = (x: any) => String(x ?? "").replace(/\|/g, "/").replace(/\s*\n\s*/g, " ").trim();
const list = (xs: any) => (Array.isArray(xs) ? xs : []);

// ---------- Google Docs connection ----------
export async function googleDocsConnection(): Promise<{ id: string; name: string; status: string } | null> {
  try {
    const r = await graphed().connections.list();
    return (r.connections || []).find((c: any) => c.toolkit === "googledocs" && /active|connected|ready/i.test(c.status)) || null;
  } catch {
    return null;
  }
}

/** Starts the Google sign-in for the account's googledocs connection; returns the URL to open (null when already active). */
export async function startGoogleDocsConnect(): Promise<string | null> {
  const r: any = await graphed().connections.start({ slug: "googledocs", name: "Script Builder" });
  return r?.authorizationUrl || null;
}

function findDocId(x: any): string | null {
  if (!x || typeof x !== "object") return null;
  for (const [k, v] of Object.entries(x)) {
    if (/^(documentId|document_id|docId|id)$/.test(k) && typeof v === "string" && v.length > 20) return v;
    const inner = findDocId(v);
    if (inner) return inner;
  }
  return null;
}

async function createGoogleDoc(title: string, markdown: string, meter?: Meter): Promise<{ status: string; url?: string; error?: string; connection?: string }> {
  const conn = await googleDocsConnection();
  if (!conn) return { status: "skipped", error: "Google Docs is not connected yet. Use 'Connect Google Docs' on the run page, then 'Create Google Doc'." };
  if (meter) { checkCap(meter); meter.tool_calls += 1; }
  try {
    const out: any = await graphed().tools.run(GDOC_TOOL, { title, markdown_text: markdown }, { connection: conn.id, timeoutSeconds: 180 } as any);
    const res = typeof out === "string" ? JSON.parse(out) : out;
    if (res?.successful === false || res?.success === false) throw new Error(String(res?.error || res?.message || "failed"));
    const id = findDocId(res);
    return { status: "ready", url: id ? `https://docs.google.com/document/d/${id}/edit` : undefined, connection: conn.id };
  } catch (e: any) {
    return { status: "error", error: String(e?.message || e).slice(0, 400), connection: conn.id };
  }
}

// ---------- the client brief ----------
export async function clientBrief(runId: string): Promise<{ title: string; markdown: string }> {
  const db = getDb();
  const run: any = await db.selectFrom("runs").innerJoin("brands", "brands.id", "runs.brand_id").selectAll("runs").select(["brands.name as brand", "brands.profile as profile"]).where("runs.id", "=", runId).executeTakeFirstOrThrow();
  const [concepts, scripts, patterns, comps] = await Promise.all([
    db.selectFrom("concepts").selectAll().where("run_id", "=", runId).orderBy("total", "desc").execute(),
    db.selectFrom("scripts").selectAll().where("run_id", "=", runId).orderBy("id").execute(),
    db.selectFrom("patterns").selectAll().where("run_id", "=", runId).orderBy("days_running", "desc").limit(8).execute(),
    db.selectFrom("competitors").selectAll().where("run_id", "=", runId).where("selected", "=", true).orderBy("rank").execute(),
  ]);
  const d: any = run.dossier || {};
  const diag: any = run.diagnosis || {};
  const w: any = diag.worksheet || {};
  const product = d.product_name || run.product_url;
  const name = String(product).toLowerCase().includes(String(run.brand).toLowerCase()) ? product : `${run.brand}: ${product}`;
  const title = `${name} · ad concepts and scripts (${new Date(run.created_at).toISOString().slice(0, 10)})`;
  const L: string[] = [`# ${title}`, "", `Product: ${run.product_url} · Run ${run.id} · ${run.mode} · ${scripts.length} script(s)`, ""];

  L.push("## 1. The market in one page", "");
  if (w.dominant_desire) L.push(`**Dominant desire:** ${w.dominant_desire.desire}. ${w.dominant_desire.why || ""}`, "");
  if (w.central_claim) L.push(`**Central claim:** ${w.central_claim}`, "");
  if (w.sophistication) L.push(`**Market sophistication:** ${w.sophistication.stage}. ${w.sophistication.rule || ""}`, "");
  if (list(w.audiences).length) L.push("**Awareness by audience**", "", ...list(w.audiences).map((a: any) => `- ${a.audience}: **${a.awareness}**. ${a.why || ""}`), "");
  if (w.mechanism) L.push(`**Mechanism:** ${w.mechanism.name}. ${w.mechanism.description || ""}`, "");
  if (diag.lf8) L.push(`**Core human desire (LF8):** ${diag.lf8.primary}. Mental movie: ${diag.lf8.mental_movie || ""}`, "");
  if (list(diag.research_summary).length) L.push("**What the research says**", "", ...list(diag.research_summary).slice(0, 8).map((p: any) => `- ${p.point}`), "");
  if (list(w.objections).length) L.push("**Objections to answer**", "", ...list(w.objections).slice(0, 5).map((o: any) => `- ${o.objection} → ${o.answer}`), "");
  if (list(w.unclaimed_territory).length) L.push("**Unclaimed territory (nobody is saying this)**", "", ...list(w.unclaimed_territory).map((x: string) => `- ${x}`), "");

  if (comps.length || patterns.length) {
    L.push("## 2. What's working now", "");
    if (comps.length) L.push(`Competitors studied: ${comps.map((c: any) => `${c.name}${c.kind === "self" ? " (this brand)" : ""}`).join(", ")}.`, "");
    if (patterns.length) {
      L.push("| Advertiser | Running | Format | Hook | Why it works |", "|---|---|---|---|---|");
      for (const p of patterns as any[]) L.push(`| ${cell(p.advertiser)} | ${p.days_running ? `${p.days_running} days` : p.outlier ? `${Number(p.outlier).toFixed(0)}× outlier` : ""} | ${cell(p.format)} | "${cell(p.data?.hook?.spoken).slice(0, 140)}" | ${cell(p.data?.why_it_works).slice(0, 200)} |`);
      L.push("");
    }
  }

  const chosen = concepts.filter((c: any) => c.chosen);
  L.push("## 3. Concepts", "", "| # | Concept | Format | Audience | Score | Scripted |", "|---|---|---|---|---|---|");
  for (const c of concepts as any[]) L.push(`| ${c.n} | ${cell(c.data.title)} | ${cell(c.data.format)} | ${cell(c.data.audience)} (${cell(c.data.awareness)}) | ${c.total}/35 | ${c.chosen ? `yes (${list(c.lengths).join(", ")}s)` : ""} |`);
  L.push("");
  for (const c of chosen as any[]) L.push(`**${c.n}. ${c.data.title}.** ${c.data.angle || ""}`, "");

  L.push("## 4. Scripts", "");
  for (const s of scripts as any[]) {
    const c: any = concepts.find((k: any) => Number(k.id) === Number(s.concept_id))?.data || {};
    const x: any = s.data || {};
    const sc = s.qa?.score;
    L.push(`### ${x.title || c.title} · ${c.format} · ${s.length_s}s · v${s.version}`, "");
    L.push(`Audience: ${c.audience} (${c.awareness}, ${c.matrix_cell}) · Desire: ${c.desire} · Claim: ${c.central_claim}`, "");
    if (sc) L.push(`QA: Schwartz ${sc.schwartz?.score}/${sc.schwartz?.max}, Story ${sc.story?.score}/${sc.story?.max}, Psychology ${sc.psychology?.score}/${sc.psychology?.max} · ${s.passed ? "passed" : "below the bar"}`, "");
    const blocks: { label: string; beats: any[] }[] = list(x.episodes).length ? list(x.episodes).map((e: any) => ({ label: `Episode ${e.n}: ${e.title || ""}`, beats: list(e.beats) })) : [{ label: "", beats: list(x.beats) }];
    for (const b of blocks) {
      if (b.label) L.push(`**${b.label}**`, "");
      L.push("| Time | Beat | Spoken | On screen | Visual |", "|---|---|---|---|---|");
      for (const t of b.beats) L.push(`| ${t.t0}-${t.t1}s | ${cell(t.marker)} ${cell(t.tension)} | ${cell(t.vo)} | ${cell(t.on_screen)} | ${cell(t.visual)} |`);
      L.push("");
    }
    if (x.lyrics?.sections) L.push("**Lyrics**", "", ...list(x.lyrics.sections).flatMap((sec: any) => [`*${sec.name}*`, ...list(sec.lines).map((l: string) => `> ${l}`), ""]));
    if (list(x.hooks).length) L.push("**Alternative hooks**", "", ...list(x.hooks).map((h: any, i: number) => `${i + 1}. "${h.spoken}" · visual: ${h.visual} · on screen: ${h.on_screen}`), "");
    if (x.cta) L.push(`**CTA:** ${x.cta}`, "");
    if (list(x.needs_client_data).length) L.push("**Needs client data before production:**", "", ...list(x.needs_client_data).map((n: string) => `- ${n}`), "");
  }
  return { title, markdown: L.join("\n") };
}

// ---------- production handoffs ----------
async function pickStyles(c: Ctx, items: { k: number; format: string; title: string; story: string }[]) {
  if (!items.length) return [];
  const out = await chatJSON<any>({
    meter: c.meter, label: "handoff-styles", tier: "fast", maxTokens: 4000,
    system: "You match finished ad scripts to locked video production styles. Pick a style only if the script's story can be told honestly in that style without changing its claims; otherwise answer \"none\". Respect each style's stated fit (e.g. food-business-only styles).",
    user: `PRODUCT: ${c.run.dossier?.product_name || ""} (${c.run.dossier?.category || ""}). ${c.run.dossier?.one_liner || ""}
STYLES:
${STYLES.map((s) => `- ${s.slug}: ${s.fits} Formats: ${s.formats.join(", ")}. Shape: ${s.shape}`).join("\n")}
SCRIPTS:
${items.map((i) => `#${i.k} [${i.format}] ${i.title}: ${i.story}`).join("\n")}
Return JSON: {"picks":[{"k":0,"style":"human-ugc|...|none","fit":"one sentence why","adapt":["3-5 short notes: how this script's beats map onto the style's shape, what to keep verbatim, what the style changes"]}]}`,
  });
  return list(out?.picks);
}

type Route = { kind: "style"; style: any; fit: string; adapt: string[] } | { kind: "live" } | { kind: "custom" };

const PRODUCT_MOMENT = /screen|app|dashboard|call|phone|ticket|order|notification|demo|product/i;

function handoffMarkdown(o: { brand: string; productUrl: string; dossier: any; profile: any; concept: any; script: any; text: string; route: Route }): { title: string; markdown: string; command: string } {
  const x = o.script.data || {};
  const claims = list(x.claims_used);
  const r = o.route;
  const dest = r.kind === "style" ? r.style.name : r.kind === "live" ? "live shoot (crew brief)" : "custom production";
  const title = `${o.brand} · ${x.title || o.concept.title} · ${o.script.length_s}s → ${dest}`;
  const command = r.kind === "style"
    ? `/${r.style.slug} Hands-off mode. Brand: ${o.brand} (${o.productUrl}). Build the ad from the approved script in the handoff package below: keep its hook, its story beats and every claim exactly as worded, and use no claims beyond "Claims allowed". Rewrite it into your own script template, run your fit check and reviewer, then build all three sizes.`
    : "";
  const L = [`# Production handoff: ${title}`, ""];
  if (r.kind === "style") L.push("## Run it", "", "In Claude Code, in a folder where the Graphed CLI is signed in, paste this command and then this whole file:", "", "```text", command, "```", "");
  else if (r.kind === "live") L.push("## Live shoot: the real product on camera", "",
    `This is a ${o.concept.format} concept: it only works if the viewer sees and hears the real product. Do not hand it to a generated video style; a generated video would invent what the product says or shows.`, "",
    "- Every on-screen product moment (calls, screens, tickets, notifications) must be a real recording of the product doing it, unedited in what it says or shows.",
    "- Actors may play customers and staff. The product's own words and screens come only from real captures.",
    "- If a real capture says something different from the script, the capture wins: rewrite the line, never the product.",
    "- Capture each product moment twice (one clean take, one backup), with screen recording plus a camera angle where possible.", "");
  else L.push("## No locked style fits", "", `No locked Graphed video style matches the ${o.concept.format} format. Produce it with a custom pipeline (e.g. the Multi-cut UGC Studio, one person talking to their phone) from the brief and script below.`, "");
  L.push("## Brief", "",
    `- **Product:** ${o.dossier?.product_name || ""}. ${o.dossier?.one_liner || ""} (${o.productUrl})`,
    `- **Audience:** ${o.concept.audience} (${o.concept.awareness}, ${o.concept.matrix_cell})`,
    `- **Desire channelled:** ${o.concept.desire}`,
    `- **Central claim:** ${o.concept.central_claim}`,
    `- **Story:** ${o.concept.archetype || ""}. ${o.concept.story || ""}`,
    `- **Format and length:** ${o.concept.format}, ${o.script.length_s}s`,
    `- **CTA:** ${x.cta || ""}`);
  if (o.profile?.voice) L.push(`- **Brand voice:** ${o.profile.voice}`);
  if (list(o.profile?.never_say).length) L.push(`- **Never say:** ${list(o.profile.never_say).join("; ")}`);
  if (list(o.profile?.cant_claim).length) L.push(`- **Claims we can't make:** ${list(o.profile.cant_claim).join("; ")}`);
  L.push("", "**Claims allowed (from the approved script, with their source):**", "", ...(claims.length ? claims.map((c: string) => `- ${c}`) : ["- none beyond what the script says"]), "");
  if (list(x.needs_client_data).length) L.push("**Confirm with the client before production:**", "", ...list(x.needs_client_data).map((n: string) => `- ${n}`), "");
  if (r.kind === "style") L.push(`## Style fit: ${r.style.name}`, "", r.fit, "", `Style shape: ${r.style.shape}`, "", ...r.adapt.map((a) => `- ${a}`), "");
  if (r.kind === "live") {
    const beats: any[] = list(x.episodes).length ? list(x.episodes).flatMap((e: any) => list(e.beats)) : list(x.beats);
    L.push("## Shot list", "", "| Time | Shot | Spoken | Capture |", "|---|---|---|---|");
    for (const b of beats) L.push(`| ${b.t0}-${b.t1}s | ${cell(b.visual)} | ${cell(b.vo)} | ${PRODUCT_MOMENT.test(`${b.visual} ${b.on_screen}`) ? "**REAL product recording**" : "camera"} |`);
    L.push("");
  }
  L.push("## Approved script", "", "```text", o.text, "```", "");
  return { title, markdown: L.join("\n"), command };
}

/** One handoff package per script. Live-demo formats go to a live shoot; the rest are matched to a locked style. */
async function buildHandoffs(c: Ctx) {
  const db = getDb();
  const runId = c.run.id;
  const d: any = c.run.dossier || {};
  const concepts = await db.selectFrom("concepts").selectAll().where("run_id", "=", runId).execute();
  const scripts = await db.selectFrom("scripts").selectAll().where("run_id", "=", runId).orderBy("id").execute();
  const items = scripts.map((s: any, k) => {
    const cd: any = concepts.find((x: any) => Number(x.id) === Number(s.concept_id))?.data || {};
    return { k, s, cd, format: String(cd.format || ""), title: s.data?.title || cd.title, story: String(cd.story || cd.angle || "").slice(0, 400), live: LIVE_DEMO.test(String(cd.format || "")) };
  });
  const food = FOOD_BUSINESS.test(`${d.category || ""} ${d.one_liner || ""} ${list(d.audiences).join(" ")} ${c.brand.name}`);
  let picks: any[] = [];
  try {
    picks = await pickStyles(c, items.filter((i) => !i.live).map(({ k, format, title, story }) => ({ k, format, title, story })));
  } catch (e: any) {
    await c.log(`style matching failed, packages go out without a style: ${String(e?.message || e).slice(0, 200)}`, undefined, "warn");
  }
  await db.deleteFrom("deliveries").where("run_id", "=", runId).where("kind", "=", "handoff").execute();
  const counts = { style: 0, live: 0, custom: 0 };
  for (const it of items) {
    const p = picks.find((x) => Number(x.k) === it.k);
    let style = !it.live && p?.style && p.style !== "none" ? styleBySlug(p.style) : undefined;
    if (style?.slug === "fruit-kitchen" && !food) style = undefined;
    const route: Route = it.live ? { kind: "live" } : style ? { kind: "style", style, fit: p?.fit || "", adapt: list(p?.adapt) } : { kind: "custom" };
    counts[route.kind]++;
    const h = handoffMarkdown({ brand: c.brand.name, productUrl: c.run.product_url, dossier: d, profile: c.brand.profile || {}, concept: it.cd, script: it.s, text: scriptText(it.s, it.cd, c.brand.name), route });
    await db.insertInto("deliveries").values({ run_id: runId, script_id: Number(it.s.id), kind: "handoff", target: route.kind === "style" ? route.style.slug : route.kind === "live" ? "live-shoot" : "custom", title: h.title, body: h.markdown, data: JSON.stringify({ command: h.command, fit: route.kind === "style" ? route.fit : null }) }).execute();
  }
  return { handoffs: items.length, ...counts };
}

export async function deliver(c: Ctx) {
  const db = getDb();
  const runId = c.run.id;
  const brief = await clientBrief(runId);
  await db.insertInto("deliveries").values({ run_id: runId, kind: "brief", title: brief.title, body: brief.markdown, data: JSON.stringify({}) }).execute();
  const h = await buildHandoffs(c);
  const doc = await createGoogleDoc(brief.title, brief.markdown, c.meter);
  await db.insertInto("deliveries").values({ run_id: runId, kind: "gdoc", target: doc.connection || null, status: doc.status, url: doc.url || null, title: brief.title, data: JSON.stringify({ error: doc.error || null }) }).execute();
  if (doc.status !== "ready") await c.log(`Google Doc ${doc.status}: ${doc.error}`, undefined, doc.status === "error" ? "warn" : "info");
  return { brief_chars: brief.markdown.length, ...h, gdoc: doc.status, gdoc_url: doc.url || null };
}

/** Rebuild only the handoff packages (the brief and the Google Doc stay). Run cost is added to the run's usage. */
export async function rebuildHandoffs(runId: string) {
  const db = getDb();
  const run: any = await db.selectFrom("runs").selectAll().where("id", "=", runId).executeTakeFirstOrThrow();
  const brand: any = await db.selectFrom("brands").selectAll().where("id", "=", run.brand_id).executeTakeFirstOrThrow();
  const meter = newMeter(2);
  const log = makeLogger(runId, () => "handoffs");
  const out = await buildHandoffs({ run, brand, meter, log, stage: "handoffs", caps: {} as any } as Ctx);
  const u: any = run.usage || {};
  await db.updateTable("runs").set({ usage: JSON.stringify({ ...u, llm_usd: +((u.llm_usd || 0) + meter.llm_usd).toFixed(4), total_usd: +((u.total_usd || 0) + meter.llm_usd).toFixed(3) }) }).where("id", "=", runId).execute();
  await log(`handoffs rebuilt: ${JSON.stringify(out)}`);
  return out;
}

/** Create (or re-create) the run's Google Doc from its stored brief. Used after connecting Google Docs. */
export async function retryGoogleDoc(runId: string) {
  const db = getDb();
  const b = await db.selectFrom("deliveries").selectAll().where("run_id", "=", runId).where("kind", "=", "brief").orderBy("id", "desc").executeTakeFirst();
  const brief = b ? { title: b.title || "Brief", markdown: b.body || "" } : await clientBrief(runId);
  const doc = await createGoogleDoc(brief.title, brief.markdown);
  await db.deleteFrom("deliveries").where("run_id", "=", runId).where("kind", "=", "gdoc").execute();
  await db.insertInto("deliveries").values({ run_id: runId, kind: "gdoc", target: doc.connection || null, status: doc.status, url: doc.url || null, title: brief.title, data: JSON.stringify({ error: doc.error || null }) }).execute();
  return doc;
}
