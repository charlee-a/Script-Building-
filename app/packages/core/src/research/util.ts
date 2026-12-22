// Pure helpers for the research stages: text normalisation, the verbatim quote check, medians, platform parsers.

/** Normalise for verbatim comparison (eveoy rule): lowercase, straight quotes, drop punctuation except $%', collapse spaces. */
export const norm = (s: string) =>
  String(s || "")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9$%' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** A quote passes only if its normalised text is a substring of the normalised source and has 5+ words. */
export function isVerbatim(quote: string, source: string): boolean {
  const q = norm(quote);
  return q.split(" ").length >= 5 && norm(source).includes(q);
}

export function median(xs: number[]): number | null {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** WEBVTT / SRT to plain text. */
export function stripVtt(s: string): string {
  return String(s || "")
    .replace(/^WEBVTT.*$/m, "")
    .split("\n")
    .filter((l) => l.trim() && !/-->/.test(l) && !/^\d+$/.test(l.trim()))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export const clip = (s: any, n: number) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n) + "…" : t;
};

export const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export const num = (x: any): number | null => {
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
};

export const toDate = (unix: any): Date | null => {
  const n = num(unix);
  if (n == null || n <= 0) return null;
  return new Date(n > 1e12 ? n : n * 1000);
};

export const dedupeBy = <T>(xs: T[], key: (x: T) => string) => {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = key(x);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

/** Name similarity for matching an advertiser/page to a competitor. Strict: the significant tokens must be equal,
 *  or one must start with the other ("Slang AI" ~ "Slang.ai Restaurants"); a name merely containing the brand
 *  ("Adorateur Mondesir Loman") does not match. */
const STOP = new Set(["ai", "inc", "llc", "the", "app", "hq", "co", "com", "io", "official", "us", "usa"]);
export const nameKey = (s: string) => norm(String(s || "").replace(/\.(ai|com|io|co|app)\b/gi, " ")).split(" ").filter((t) => t && !STOP.has(t)).join("");
export function nameMatch(a: string, b: string): boolean {
  const A = nameKey(a), B = nameKey(b);
  if (!A || !B) return norm(a) === norm(b);
  if (A === B) return true;
  const [short, long] = A.length <= B.length ? [A, B] : [B, A];
  return short.length >= 4 && long.startsWith(short);
}

// ---------------------------------------------------------------- Meta Ad Library

export type MetaAd = {
  ad_id: string; page_id: string | null; page_name: string | null; url: string | null;
  started_at: Date | null; ended_at: Date | null; days_running: number | null; is_active: boolean | null;
  collation_count: number | null; format: string | null; body: string | null; title: string | null; cta: string | null;
  link_url: string | null; video_url: string | null;
};

/** Normalises one Meta ad from company/ads, search/ads (snake_case) or adLibrary/ad (camelCase). */
export function parseMetaAd(a: any, now = Date.now()): MetaAd {
  const s = a.snapshot || {};
  const start = toDate(a.start_date ?? a.startDate);
  const end = toDate(a.end_date ?? a.endDate);
  const active = a.is_active ?? a.isActive ?? null;
  const endMs = Math.min(end ? end.getTime() : now, now);
  const days = start ? Math.max(0, Math.round((endMs - start.getTime()) / 86400000)) : null;
  const cards: any[] = s.cards || [];
  const vids: any[] = [...(s.videos || []), ...cards.filter((c) => c.video_hd_url || c.video_sd_url)];
  const v = vids[0];
  const bodyText = s.body?.text ?? (typeof s.body === "string" ? s.body : null) ?? cards[0]?.body ?? null;
  const id = String(a.ad_archive_id ?? a.adArchiveID ?? a.id ?? "");
  return {
    ad_id: id,
    page_id: a.page_id ?? a.pageID ?? s.page_id ?? null,
    page_name: a.page_name ?? a.pageName ?? s.page_name ?? null,
    url: a.url || (id ? `https://www.facebook.com/ads/library/?id=${id}` : null),
    started_at: start,
    ended_at: end,
    days_running: days,
    is_active: active,
    collation_count: num(a.collation_count ?? a.collationCount),
    format: s.display_format ?? null,
    body: bodyText && !/\{\{.*\}\}/.test(bodyText) ? bodyText : bodyText,
    title: s.title ?? cards[0]?.title ?? null,
    cta: s.cta_text ?? cards[0]?.cta_text ?? null,
    link_url: s.link_url ?? cards[0]?.link_url ?? null,
    video_url: v ? v.video_sd_url || v.video_hd_url || null : null,
  };
}

/** Winner tiers from the user's criteria: 30+ days = winner, 60+ = strong. */
export function tierFor(days: number | null): "strong" | "winner" | null {
  if (days == null) return null;
  return days >= 60 ? "strong" : days >= 30 ? "winner" : null;
}

/** Ranking score: days running (capped at 180) weighted up by the number of variants of the same idea. */
export function adScore(days: number | null, variants: number | null): number {
  const d = Math.min(days || 0, 180);
  return Math.round(d * (1 + 0.35 * Math.log2(Math.max(1, variants || 1))) * 10) / 10;
}

/** Key that groups variants of the same idea (same copy) inside one brand. */
export const ideaKey = (ad: { body: string | null; title: string | null }) => norm(`${ad.title || ""} ${ad.body || ""}`).slice(0, 120);

// ---------------------------------------------------------------- organic posts

export type Post = {
  platform: "tiktok" | "youtube" | "instagram"; post_id: string; url: string; creator: string | null; caption: string | null;
  views: number | null; likes: number | null; comments: number | null; posted_at: Date | null; duration_s: number | null;
};

export function parseTikTok(x: any): Post | null {
  const a = x?.aweme_info || x;
  if (!a) return null;
  const id = String(a.aweme_id || a.id || "");
  const handle = a.author?.unique_id || a.author?.uniqueId || null;
  const url = a.url || a.share_url || (handle && id ? `https://www.tiktok.com/@${handle}/video/${id}` : "");
  if (!id || !url) return null;
  const st = a.statistics || a.stats || {};
  const dur = num(a.video?.duration);
  return {
    platform: "tiktok", post_id: id, url: url.split("?")[0], creator: handle, caption: a.desc ?? null,
    views: num(st.play_count ?? st.playCount), likes: num(st.digg_count ?? st.diggCount), comments: num(st.comment_count ?? st.commentCount),
    posted_at: toDate(a.create_time ?? a.createTime), duration_s: dur == null ? null : dur > 1000 ? dur / 1000 : dur,
  };
}

export function parseYouTube(v: any): Post | null {
  if (!v?.url) return null;
  const id = String(v.id || (v.url.match(/[?&]v=([^&]+)/) || v.url.match(/shorts\/([^?]+)/) || [])[1] || v.url);
  return {
    platform: "youtube", post_id: id, url: v.url, creator: v.channel?.handle || v.channel?.title || v.channel?.id || null,
    caption: v.title ?? v.description ?? null, views: num(v.viewCountInt), likes: num(v.likeCountInt), comments: num(v.commentCountInt),
    posted_at: v.publishDate ? new Date(v.publishDate) : null,
    duration_s: num(v.lengthSeconds) ?? (num(v.durationMs) != null ? Number(v.durationMs) / 1000 : null),
  };
}

export function parseInstagram(r: any): Post | null {
  const m = r?.media || r;
  if (!m) return null;
  const code = m.shortcode || m.code;
  const url = m.url || (code ? `https://www.instagram.com/reel/${code}/` : "");
  if (!url) return null;
  const cap = typeof m.caption === "string" ? m.caption : m.caption?.text ?? m.edge_media_to_caption?.edges?.[0]?.node?.text ?? null;
  return {
    platform: "instagram", post_id: String(code || m.id || url), url, creator: m.owner?.username || m.user?.username || null, caption: cap,
    views: num(m.play_count ?? m.video_play_count ?? m.video_view_count ?? m.view_count), likes: num(m.like_count), comments: num(m.comment_count),
    posted_at: toDate(m.taken_at ?? m.taken_at_timestamp), duration_s: num(m.video_duration),
  };
}

/** Plays per post from any creator-feed response (TikTok aweme_list, YouTube shorts/videos, Instagram items). */
export function feedViews(res: any): number[] {
  const arr: any[] = res?.aweme_list || res?.shorts || res?.videos || res?.items || res?.reels || [];
  return arr
    .map((x) => {
      const m = x?.media || x;
      return num(m?.statistics?.play_count ?? m?.viewCountInt ?? m?.play_count ?? m?.video_play_count ?? m?.video_view_count ?? m?.view_count);
    })
    .filter((n): n is number => n != null);
}
