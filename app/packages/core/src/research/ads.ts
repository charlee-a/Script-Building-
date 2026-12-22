// Stage 2. Competitor ad mining (always first). Meta active ads per brand -> days running, variants, tiers;
// winning video ads transcribed (ad transcript endpoint, Whisper fallback for short ads). TikTok ad library best-effort.
import { pool, tryTool } from "../graphed";
import { getDb } from "../db/index";
import type { Ctx } from "./ctx";
import { adScore, host, ideaKey, nameMatch, parseMetaAd, tierFor, toDate, type MetaAd } from "./util";

type Row = MetaAd & { competitor_id: number; platform: string; variants: number; tier: string | null; score: number; transcript?: string | null; transcript_source?: string | null; duration_s?: number | null };

export async function mineAds(c: Ctx) {
  const db = getDb();
  const comps = await db.selectFrom("competitors").selectAll().where("run_id", "=", c.run.id).where("selected", "=", true).orderBy("rank").execute();
  const country = c.run.brief?.country || "US";
  const all: Row[] = [];
  const perBrand: Record<string, { ads: number; winners: number; strong: number; tiktok: number }> = {};

  await pool(comps, 3, async (comp) => {
    const stats = (perBrand[comp.name] = { ads: 0, winners: 0, strong: 0, tiktok: 0 });
    // Meta
    if (comp.meta_page_id) {
      const ads: MetaAd[] = [];
      let cursor: string | undefined;
      for (let p = 0; p < c.caps.adPagesPerBrand; p++) {
        const r = await tryTool<any>("scrapecreators:v1/facebook/adLibrary/company/ads", { pageId: comp.meta_page_id, status: "ACTIVE", country, ...(cursor ? { cursor } : {}) }, c);
        for (const raw of (r?.results || []) as any[]) ads.push(parseMetaAd(raw));
        cursor = r?.cursor;
        if (!cursor || !(r?.results || []).length) break;
      }
      const uniq = [...new Map(ads.filter((a) => a.ad_id).map((a) => [a.ad_id, a])).values()];
      // Wrong-page guard: if the brand's domain is known and its ads link somewhere, at least one must land on that domain.
      const dom = (comp.domain || "").replace(/^www\./, "").toLowerCase();
      const hosts = uniq.map((a) => (a.link_url ? host(a.link_url) : "")).filter((h) => h && !/facebook\.com|fb\.me|instagram\.com|apps\.apple\.com|play\.google\.com/.test(h));
      if (dom && hosts.length && !hosts.some((h) => h === dom || h.endsWith("." + dom))) {
        await c.log(`page "${comp.meta_page_name}" for ${comp.name} looks wrong: its ads link to ${[...new Set(hosts)].slice(0, 3).join(", ")}, not ${dom}. Skipped.`, null, "warn");
        await getDb().updateTable("competitors").set({ meta_page_id: null, evidence: JSON.stringify([...((comp.evidence as any[]) || []), { source: "ads_guard", note: `rejected page ${comp.meta_page_name}` }]) }).where("id", "=", comp.id).execute();
        uniq.length = 0;
      }
      // variants of the same idea: same copy inside this brand, or Meta's own collation count
      const groupSize = new Map<string, number>();
      for (const a of uniq) groupSize.set(ideaKey(a), (groupSize.get(ideaKey(a)) || 0) + 1);
      for (const a of uniq) {
        const variants = Math.max(a.collation_count || 1, ideaKey(a) ? groupSize.get(ideaKey(a)) || 1 : 1);
        const tier = tierFor(a.days_running);
        all.push({ ...a, competitor_id: Number(comp.id), platform: "meta", variants, tier, score: adScore(a.days_running, variants) });
        stats.ads++;
        if (tier) stats.winners++;
        if (tier === "strong") stats.strong++;
      }
    }
    // TikTok ad library: advertiser search is fuzzy, so keep only ads whose advertiser name matches.
    const t = await tryTool<any>("scrapecreators:v1/tiktok/ad-library/search", { advertiser_name: comp.name }, c);
    for (const a of ((t?.ads || []) as any[]).filter((x) => nameMatch(comp.name, x.name || ""))) {
      const start = toDate(a.first_shown_date), end = toDate(a.last_shown_date);
      const days = start ? Math.round(((end?.getTime() || Date.now()) - start.getTime()) / 86400000) : null;
      all.push({
        ad_id: String(a.id), page_id: null, page_name: a.name || comp.name, url: a.url || null, started_at: start, ended_at: end, days_running: days, is_active: null,
        collation_count: null, format: a.videos?.length ? "VIDEO" : "IMAGE", body: a.title || null, title: a.subject || null, cta: null, link_url: null,
        video_url: a.videos?.[0]?.video_url || null, competitor_id: Number(comp.id), platform: "tiktok", variants: 1, tier: tierFor(days), score: adScore(days, 1),
      });
      stats.tiktok++;
    }
  });

  // Transcribe winning Meta video ads: best per brand first, then the global cap. Our own top ads are always included.
  const selfId = Number(comps.find((x) => x.kind === "self")?.id);
  const pickedIds = new Set<string>();
  const picks: Row[] = [];
  for (const comp of comps) {
    const mine = all
      .filter((a) => a.platform === "meta" && a.competitor_id === Number(comp.id) && a.video_url && (a.tier || a.competitor_id === selfId))
      .sort((a, b) => b.score - a.score);
    const seenIdea = new Set<string>();
    for (const a of mine) {
      if (picks.length >= c.caps.transcribeTotal) break;
      const k = ideaKey(a);
      if (k && seenIdea.has(k)) continue; // one transcript per idea
      seenIdea.add(k);
      picks.push(a);
      pickedIds.add(a.ad_id);
      if (seenIdea.size >= c.caps.transcribePerBrand) break;
    }
  }
  let whisper = 0;
  await pool(picks, 3, async (a) => {
    const r = await tryTool<any>("scrapecreators:v1/facebook/adLibrary/ad/transcript", { id: a.ad_id }, c);
    const text = String(r?.transcript || "").trim();
    a.duration_s = r?.duration_seconds != null ? Number(r.duration_seconds) : null;
    if (text) {
      a.transcript = text;
      a.transcript_source = "meta_ad_transcript";
      return;
    }
    if (a.video_url && (a.duration_s == null || a.duration_s <= c.caps.whisperMaxSeconds) && whisper < 6) {
      whisper++;
      const w = await tryTool<any>("graphed:transcription", { url: a.video_url }, c, 300);
      const wt = ((w?.segments || []) as any[]).map((s) => s.text).join(" ").trim();
      if (wt) {
        a.transcript = wt;
        a.transcript_source = "whisper";
        a.duration_s = Number(w.duration_seconds || a.duration_s || 0) || null;
      }
    }
  });

  // Save.
  const rows = all.map((a) => ({
    run_id: c.run.id, competitor_id: a.competitor_id, platform: a.platform, ad_id: a.ad_id, page_name: a.page_name, url: a.url,
    started_at: a.started_at, ended_at: a.ended_at, days_running: a.days_running, is_active: a.is_active, variants: a.variants, format: a.format,
    body: a.body, title: a.title, cta: a.cta, link_url: a.link_url, video_url: a.video_url, tier: a.tier, score: a.score,
    transcript: a.transcript ?? null, transcript_source: a.transcript_source ?? null, duration_s: a.duration_s ?? null,
  }));
  for (let i = 0; i < rows.length; i += 200) {
    await db.insertInto("ads").values(rows.slice(i, i + 200)).onConflict((oc) => oc.columns(["run_id", "platform", "ad_id"]).doNothing()).execute();
  }
  return { per_brand: perBrand, ads: rows.length, transcribed: picks.filter((a) => a.transcript).length, whisper };
}
