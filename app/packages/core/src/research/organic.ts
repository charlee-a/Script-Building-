// Stage 3. Organic inspiration: search TikTok, YouTube and Instagram on problem/desire terms (not brand terms),
// keep posts relevant to this buyer, score each against its creator's median views, keep the outliers, transcribe them.
import { chatJSON } from "../llm";
import { pool, tryTool } from "../graphed";
import { getDb } from "../db/index";
import type { Ctx } from "./ctx";
import { clip, dedupeBy, feedViews, median, parseInstagram, parseTikTok, parseYouTube, stripVtt, type Post } from "./util";

type P = Post & { query: string; relevant?: boolean; creator_median?: number | null; outlier?: number | null; kept?: boolean; transcript?: string | null };

export async function organic(c: Ctx) {
  const d = c.run.dossier;
  const n = c.caps.organicQueries;
  // 1. Search terms per platform, from the buyer's own words.
  const plan = await chatJSON<any>({
    meter: c.meter,
    tier: "fast",
    label: "organic-queries",
    system: "You plan social-media searches for ad research. Return only JSON.",
    user: `# BUYER\n${JSON.stringify(d.icp)}\n# PROBLEM PHRASES\n${JSON.stringify(d.problem_phrases)}\n# DESIRE PHRASES\n${JSON.stringify(d.desire_phrases)}\n# CATEGORY\n${d.category}
TASK: Write ${n} search queries per platform that would surface popular organic videos made by or for this buyer about the problem or the desire (not about any brand). 2-5 plain words each, the way people search on that platform. Mix problem and desire.
Return JSON: {"tiktok":[""],"youtube":[""],"instagram":[""]}`,
  });
  const jobs: { platform: "tiktok" | "youtube" | "instagram"; q: string }[] = [
    ...(plan.tiktok || []).slice(0, n).map((q: string) => ({ platform: "tiktok" as const, q })),
    ...(plan.youtube || []).slice(0, n).map((q: string) => ({ platform: "youtube" as const, q })),
    ...(plan.instagram || []).slice(0, n).map((q: string) => ({ platform: "instagram" as const, q })),
  ];
  const found: P[] = [];
  await pool(jobs, 3, async ({ platform, q }) => {
    if (platform === "tiktok") {
      const r = await tryTool<any>("scrapecreators:v1/tiktok/search/keyword", { query: q, region: c.run.brief?.country || "US", trim: true }, c);
      for (const x of r?.search_item_list || []) { const p = parseTikTok(x); if (p) found.push({ ...p, query: q }); }
    } else if (platform === "youtube") {
      const r = await tryTool<any>("scrapecreators:v1/youtube/search", { query: q }, c);
      for (const x of r?.videos || []) { const p = parseYouTube(x); if (p) found.push({ ...p, query: q }); }
    } else {
      const r = await tryTool<any>("scrapecreators:v2/instagram/reels/search", { query: q }, c);
      for (const x of r?.reels || []) { const p = parseInstagram(x); if (p) found.push({ ...p, query: q }); }
    }
  });
  const posts = dedupeBy(found, (p) => `${p.platform}:${p.post_id}`);
  await c.log(`${posts.length} posts from ${jobs.length} searches`);

  // 2. Relevance triage (top 80 by views).
  const cand = [...posts].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 80);
  if (cand.length) {
    const tri = await chatJSON<any>({
      meter: c.meter,
      tier: "fast",
      label: "organic-triage",
      system: "You filter social posts for ad research. Return only JSON.",
      user: `# BUYER\n${JSON.stringify(d.icp)}\n# CATEGORY\n${d.category}\n# POSTS (id | platform | creator | views | text)\n${cand.map((p, i) => `${i} | ${p.platform} | ${p.creator} | ${p.views ?? "?"} | ${clip(p.caption, 160)}`).join("\n")}
TASK: Keep posts that are about this buyer's world, problem or desire (useful inspiration for an ad aimed at them), including competitors' organic posts. Drop pranks, unrelated entertainment and other niches.
Return JSON: {"keep":[0,3]}`,
    });
    const keep = new Set<number>((tri.keep || []).map(Number));
    cand.forEach((p, i) => (p.relevant = keep.has(i)));
  }
  const relevant = cand.filter((p) => p.relevant);

  // 3. Creator medians for the most-viewed relevant creators.
  const creators = dedupeBy([...relevant].sort((a, b) => (b.views || 0) - (a.views || 0)), (p) => `${p.platform}:${p.creator}`).filter((p) => p.creator).slice(0, c.caps.medianCreators);
  const med = new Map<string, number | null>();
  await pool(creators, 3, async (p) => {
    const h = String(p.creator).replace(/^@/, "");
    let r: any = null;
    if (p.platform === "tiktok") r = await tryTool<any>("scrapecreators:v3/tiktok/profile/videos", { handle: h, trim: true }, c);
    else if (p.platform === "youtube") r = await tryTool<any>(p.duration_s != null && p.duration_s <= 180 ? "scrapecreators:v1/youtube/channel/shorts" : "scrapecreators:v1/youtube/channel-videos", { handle: h }, c);
    else r = await tryTool<any>("scrapecreators:v1/instagram/user/reels", { handle: h, trim: true }, c);
    const views = feedViews(r);
    med.set(`${p.platform}:${p.creator}`, views.length >= 4 ? median(views) : null);
  });
  for (const p of relevant) {
    const m = med.get(`${p.platform}:${p.creator}`);
    if (m == null || !p.views) continue;
    p.creator_median = m;
    p.outlier = Math.round((p.views / Math.max(m, 1)) * 10) / 10;
    p.kept = p.outlier >= c.caps.outlierMin;
  }
  const kept = relevant.filter((p) => p.kept).sort((a, b) => (b.outlier || 0) - (a.outlier || 0));

  // 4. Transcripts for the best outliers.
  await pool(kept.slice(0, c.caps.organicTranscripts), 3, async (p) => {
    if (p.platform === "tiktok") {
      const r = await tryTool<any>("scrapecreators:v1/tiktok/video/transcript", { url: p.url }, c);
      p.transcript = r?.transcript ? stripVtt(r.transcript) : null;
    } else if (p.platform === "youtube") {
      const r = await tryTool<any>("scrapecreators:v1/youtube/video/transcript", { url: p.url }, c);
      p.transcript = r?.transcript_only_text ? String(r.transcript_only_text).replace(/\s+/g, " ").trim() : null;
    } else {
      const r = await tryTool<any>("scrapecreators:v2/instagram/media/transcript", { url: p.url }, c);
      p.transcript = r?.transcripts?.[0]?.text || null;
    }
  });

  const rows = posts.map((p: P) => ({
    run_id: c.run.id, platform: p.platform, post_id: p.post_id, url: p.url, creator: p.creator, query: p.query, caption: p.caption ? clip(p.caption, 2000) : null,
    views: p.views, likes: p.likes, comments: p.comments, posted_at: p.posted_at, duration_s: p.duration_s, relevant: p.relevant ?? null,
    creator_median: p.creator_median ?? null, outlier: p.outlier ?? null, kept: !!p.kept, transcript: p.transcript ?? null,
  }));
  for (let i = 0; i < rows.length; i += 200) {
    await getDb().insertInto("organic_posts").values(rows.slice(i, i + 200)).onConflict((oc) => oc.columns(["run_id", "platform", "post_id"]).doNothing()).execute();
  }
  return {
    searched: posts.length, relevant: relevant.length, creators_scored: med.size, outliers: kept.length,
    top: kept.slice(0, 5).map((p) => `${p.platform} @${p.creator} ${p.outlier}x (${p.views} views)`),
  };
}
