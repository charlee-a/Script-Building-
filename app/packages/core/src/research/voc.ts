// Stage 4. Voice of customer: Reddit threads, review pages, comments on outlier posts, and (for local-business buyers)
// Google reviews from their own customers. The model extracts quotes; each is kept only if it is word for word in its source.
import { chatJSON } from "../llm";
import { pool, tryTool } from "../graphed";
import { getDb } from "../db/index";
import type { Ctx } from "./ctx";
import { clip, dedupeBy, host, isVerbatim, nameMatch } from "./util";

type Doc = { id: string; type: "reddit" | "review" | "comment" | "end_customer_review"; url: string; title?: string; text: string };

const REVIEW_HOSTS = /(^|\.)(g2\.com|capterra\.com|trustpilot\.com|getapp\.com|softwareadvice\.com|trustradius\.com|sourceforge\.net|featuredcustomers\.com|producthunt\.com|apps\.apple\.com|play\.google\.com|yelp\.com|amazon\.com|bbb\.org)$/;

function flattenComments(list: any[], out: string[] = [], depth = 0): string[] {
  for (const x of list || []) {
    const b = x?.body ?? x?.data?.body;
    if (b && out.length < 80) out.push(String(b));
    const rep = Array.isArray(x?.replies) ? x.replies : x?.replies?.data?.children || x?.replies?.comments || [];
    if (depth < 2 && rep?.length) flattenComments(rep, out, depth + 1);
  }
  return out;
}

export async function voc(c: Ctx) {
  const d = c.run.dossier;
  const docs: Doc[] = [];

  // 1. Reddit: search, triage, read the best threads.
  const plan = await chatJSON<any>({
    meter: c.meter,
    tier: "fast",
    label: "reddit-queries",
    system: "You plan Reddit searches for voice-of-customer research. Return only JSON.",
    user: `# BUYER\n${JSON.stringify(d.icp)}\n# PROBLEM PHRASES\n${JSON.stringify(d.problem_phrases)}\n# DESIRE PHRASES\n${JSON.stringify(d.desire_phrases)}\n# CATEGORY\n${d.category}
TASK: ${c.caps.redditQueries} Reddit searches (2-5 plain words; keyword search, not sentences) that would surface this buyer describing the problem, failed fixes, or what they want, in their own words. At most one may name the category of product.
Return JSON: {"queries":[""]}`,
  });
  const posts: any[] = [];
  await pool((plan.queries || []).slice(0, c.caps.redditQueries), 3, async (q: string) => {
    const r = await tryTool<any>("scrapecreators:v1/reddit/search", { query: q, trim: true }, c);
    for (const p of r?.posts || []) posts.push({ ...p, query: q });
  });
  const uniq = dedupeBy(posts, (p) => String(p.url || p.id)).filter((p) => Number(p.num_comments || 0) >= 3);
  let threads: any[] = [];
  if (uniq.length) {
    const tri = await chatJSON<any>({
      meter: c.meter,
      tier: "fast",
      label: "reddit-triage",
      system: "You pick Reddit threads for voice-of-customer research. Return only JSON.",
      user: `# BUYER\n${JSON.stringify(d.icp)}\n# CATEGORY\n${d.category}\n# THREADS (i | r/sub | comments | title | start of post)\n${uniq.slice(0, 60).map((p, i) => `${i} | r/${p.subreddit} | ${p.num_comments} | ${clip(p.title, 120)} | ${clip(p.selftext, 200)}`).join("\n")}
TASK: Pick up to ${c.caps.redditThreads} threads most likely to hold this buyer (or their staff or customers) describing the problem, failed fixes, objections or wants in their own words. Skip promos, vendor posts and off-topic threads.
Return JSON: {"keep":[0]}`,
    });
    threads = (tri.keep || []).map(Number).map((i: number) => uniq[i]).filter(Boolean).slice(0, c.caps.redditThreads);
  }
  await pool(threads, 3, async (p) => {
    const r = await tryTool<any>("scrapecreators:v1/reddit/post/comments", { url: p.url, trim: true }, c);
    const bodies = flattenComments(r?.comments || []);
    const post = r?.post || p;
    const text = [post.title, post.selftext, ...bodies].filter(Boolean).join("\n\n");
    if (text.length > 100) docs.push({ id: "", type: "reddit", url: String(p.url), title: post.title, text: clip(text, 9000) });
  });

  // 2. Review pages for the brand and its top competitors.
  const comps = await getDb().selectFrom("competitors").select(["name", "kind", "rank"]).where("run_id", "=", c.run.id).where("selected", "=", true).orderBy("rank").execute();
  const names = [c.brand.name, ...comps.filter((x) => x.kind !== "self").slice(0, 2).map((x) => x.name)];
  const links: { url: string; who: string }[] = [];
  await pool(names, 3, async (name) => {
    const r = await tryTool<any>("serper:search", { q: `${name} reviews`, num: 10 }, c);
    for (const o of r?.organic || []) {
      const u = String(o.link || "");
      if (REVIEW_HOSTS.test(host(u)) && nameMatch(name, `${o.title || ""} ${u}`)) links.push({ url: u, who: name });
    }
  });
  const pages = dedupeBy(links, (l) => l.url).slice(0, c.caps.reviewPages);
  if (pages.length) {
    const r = await tryTool<any>("exa:contents", { urls: pages.map((p) => p.url) }, c);
    for (const x of r?.results || []) if (String(x.text || "").length > 200) docs.push({ id: "", type: "review", url: String(x.url || x.id), title: x.title, text: clip(x.text, 9000) });
  }

  // 3. Comments on the best organic outliers.
  const outl = await getDb().selectFrom("organic_posts").select(["platform", "url", "caption"]).where("run_id", "=", c.run.id).where("kept", "=", true).orderBy("outlier", "desc").limit(c.caps.commentPosts).execute();
  await pool(outl, 3, async (p) => {
    let list: string[] = [];
    if (p.platform === "tiktok") list = ((await tryTool<any>("scrapecreators:v1/tiktok/video/comments", { url: p.url, trim: true }, c))?.comments || []).map((x: any) => x.text);
    else if (p.platform === "youtube") list = ((await tryTool<any>("scrapecreators:v1/youtube/video/comments", { url: p.url }, c))?.comments || []).map((x: any) => x.content || x.text);
    else list = ((await tryTool<any>("scrapecreators:v2/instagram/post/comments", { url: p.url }, c))?.comments || []).map((x: any) => x.text);
    list = list.filter(Boolean);
    if (list.length >= 3) docs.push({ id: "", type: "comment", url: p.url, title: clip(p.caption, 100), text: clip(list.join("\n"), 6000) });
  });

  // 4. The buyer's own customers, when the buyer is a local business.
  if (d.end_customer_place_query) {
    const m = await tryTool<any>("serper:maps", { q: d.end_customer_place_query }, c);
    const places = ((m?.places || []) as any[]).filter((p) => p.placeId).sort((a, b) => Number(b.ratingCount || 0) - Number(a.ratingCount || 0)).slice(0, 3);
    await pool(places, 3, async (pl) => {
      const r = await tryTool<any>("serper:reviews", { placeId: pl.placeId }, c);
      const rv: any[] = r?.reviews || [];
      if (rv.length) docs.push({ id: "", type: "end_customer_review", url: rv[0]?.link || `https://www.google.com/maps/place/?q=place_id:${pl.placeId}`, title: pl.title, text: rv.map((x) => x.snippet).filter(Boolean).join("\n") });
    });
  }
  docs.forEach((x, i) => (x.id = `D${i + 1}`));
  await c.log(`${docs.length} sources`, docs.map((x) => ({ id: x.id, type: x.type, url: x.url, chars: x.text.length })));

  // 5. Extract quotes in batches; keep only verbatim ones.
  const batches: Doc[][] = [];
  let cur: Doc[] = [], size = 0;
  for (const x of docs) {
    if (cur.length && size + x.text.length > 32000) { batches.push(cur); cur = []; size = 0; }
    cur.push(x); size += x.text.length;
  }
  if (cur.length) batches.push(cur);
  const kept: any[] = [];
  const seen = new Set<string>();
  let proposed = 0;
  await pool(batches, 2, async (b) => {
    const out = await chatJSON<any>({
      meter: c.meter,
      tier: "fast",
      label: "extract-quotes",
      system: "You extract verbatim voice-of-customer quotes for ad research. Return only JSON.",
      user: `# BUYER\n${JSON.stringify(d.icp)}\n# END CUSTOMER (the buyer's own customers, if any)\n${JSON.stringify(d.end_customer)}\n# PRODUCT CATEGORY\n${d.category}
# SOURCES\n${b.map((x) => `=== ${x.id} | ${x.type} | ${x.url}\n${x.title ? "TITLE: " + x.title + "\n" : ""}${x.text}`).join("\n\n")}

TASK: Pull up to ${Math.min(30, b.length * 8)} quotes that show the problem, its cost, failed fixes, trigger moments, objections, desires or the words people use.
- COPY EXACTLY: one continuous span copied character for character from one source; cut only at word boundaries; no edits, no joining, no "...".
- 6-45 words each. Prefer vivid, specific, emotional lines over generic advice. Skip vendor marketing copy.
- speaker: "icp" (the buyer), "end_customer" (the buyer's customer), or "other".
- tags from: problem, cost, failed_fix, trigger, objection, desire, outcome, competitor_mention, price, proof, identity.
- intensity 1-3 (3 = raw, specific, emotional).
Return JSON: {"quotes":[{"source_id":"D1","quote":"","speaker":"icp","tags":[""],"intensity":2,"why":"what it reveals"}]}`,
    });
    const byId = new Map(b.map((x) => [x.id, x]));
    for (const q of out.quotes || []) {
      proposed++;
      const src = byId.get(String(q.source_id));
      const text = String(q.quote || "").trim();
      if (!src || !isVerbatim(text, `${src.title || ""}\n${src.text}`)) continue;
      const k = text.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      kept.push({ src, q, text });
    }
  });
  kept.sort((a, b) => (Number(b.q.intensity) || 0) - (Number(a.q.intensity) || 0));
  const rows = kept.map((k, i) => ({
    id: `${c.run.id}-Q${String(i + 1).padStart(3, "0")}`, run_id: c.run.id, source_type: k.src.type, source_url: k.src.url, quote: k.text,
    speaker: ["icp", "end_customer", "other"].includes(k.q.speaker) ? k.q.speaker : "other", tags: JSON.stringify((k.q.tags || []).map(String)),
    intensity: Math.max(1, Math.min(3, Number(k.q.intensity) || 1)), why: k.q.why ? String(k.q.why) : null,
  }));
  if (rows.length) await getDb().insertInto("voc_quotes").values(rows).execute();
  const byType: Record<string, number> = {};
  for (const r of rows) byType[r.source_type] = (byType[r.source_type] || 0) + 1;
  return { sources: docs.length, proposed, kept: rows.length, dropped_not_verbatim: proposed - rows.length, by_source: byType };
}
