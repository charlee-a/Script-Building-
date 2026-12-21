// Stage 1. Find competitors: Meta Ad Library keyword search (grouped by advertiser) + web search + user-named ones.
// The model picks real competitors from that evidence; each gets its Meta page resolved for stage 2.
import { chatJSON } from "../llm";
import { pool, tryTool } from "../graphed";
import { getDb } from "../db/index";
import type { Ctx } from "./ctx";
import { clip, host, nameKey, nameMatch, norm, parseMetaAd } from "./util";

type Group = { key: string; page_name: string; page_id: string | null; ads: number; queries: Set<string>; samples: string[]; link_hosts: Set<string> };

export async function discoverCompetitors(c: Ctx) {
  const d = c.run.dossier;
  if (!d) throw new Error("No dossier: run intake first");
  const country = c.run.brief?.country || "US";
  const self = c.brand;

  // 1. Meta ads by keyword, grouped by advertiser.
  const groups = new Map<string, Group>();
  const metaQ: string[] = (d.meta_ad_queries || []).slice(0, 5).map(String);
  await pool(metaQ, 3, async (q) => {
    const r = await tryTool<any>("scrapecreators:v1/facebook/adLibrary/search/ads", { query: q, status: "ACTIVE", country }, c);
    for (const raw of (r?.searchResults || r?.results || []) as any[]) {
      const ad = parseMetaAd(raw);
      if (!ad.page_name) continue;
      const key = ad.page_id || norm(ad.page_name);
      const g = groups.get(key) || { key, page_name: ad.page_name, page_id: ad.page_id, ads: 0, queries: new Set(), samples: [], link_hosts: new Set() };
      g.ads++;
      g.queries.add(q);
      if (ad.body && g.samples.length < 2) g.samples.push(clip(ad.body, 180));
      if (ad.link_url) g.link_hosts.add(host(ad.link_url));
      groups.set(key, g);
    }
  });

  // 2. Web search for competing products.
  const web: { title: string; url: string; query: string }[] = [];
  await pool((d.web_competitor_queries || []).slice(0, 2).map(String) as string[], 2, async (q: string) => {
    const r = await tryTool<any>("exa:search", { query: q, numResults: 10 }, c);
    for (const x of r?.results || []) web.push({ title: String(x.title || ""), url: String(x.url || ""), query: q });
  });

  const advertisers = [...groups.values()].sort((a, b) => b.ads - a.ads).slice(0, 40);
  await c.log(`${advertisers.length} advertisers from ${metaQ.length} Meta searches, ${web.length} web results`);

  // 3. The model picks the competitors.
  const pick = await chatJSON<any>({
    meter: c.meter,
    tier: "smart",
    label: "pick-competitors",
    system: "You are a competitive-research analyst at a performance-creative agency. Pick real competitors from evidence only. Return only JSON.",
    user: `# OUR PRODUCT\n${JSON.stringify({ brand: self.name, domain: self.domain, product: d.product_name, one_liner: d.one_liner, category: d.category, icp: d.icp })}
# COMPETITORS THE USER OR SITE NAMED (always include these if they are real companies)\n${JSON.stringify(d.known_competitors || [])}
# META ADVERTISERS FOUND BY KEYWORD (key | page | active ads seen | queries matched | landing hosts | sample copy)
${advertisers.map((g) => `${g.key} | ${g.page_name} | ${g.ads} | ${[...g.queries].join("; ")} | ${[...g.link_hosts].join(",")} | ${g.samples.join(" /// ")}`).join("\n")}
# WEB RESULTS\n${web.map((w) => `${w.title} | ${w.url}`).join("\n")}

TASK: List the competitors for ${self.name}.
- "direct": sells a product that does the same job for the same buyer. "adjacent": same buyer and desire, different kind of product (worth watching, not mined).
- Exclude ${self.name} itself, marketplaces, publishers, agencies, review sites, and advertisers that only matched a keyword by accident.
- Rank direct competitors by how much they matter to this buyer (heavy current advertising counts for a lot). Up to ${c.caps.competitors + 4} direct, up to 4 adjacent.
- meta_key: the advertiser key from the list if this competitor is there, else null. domain: its website domain if known.
Return JSON: {"competitors":[{"name":"","domain":null,"kind":"direct|adjacent","meta_key":null,"why":"one line","evidence":"what in the lists shows it"}]}`,
  });

  const list: any[] = (pick.competitors || []).filter((x: any) => x?.name && !nameMatch(x.name, self.name));
  const direct = list.filter((x) => x.kind !== "adjacent");
  const named = (d.known_competitors || []) as string[];
  // user-named ones first, then the model's ranking; cap the mined set
  const ordered = [...direct.filter((x) => named.some((n) => nameMatch(n, x.name))), ...direct.filter((x) => !named.some((n) => nameMatch(n, x.name)))];
  const mined = ordered.slice(0, c.caps.competitors);

  // 4. Resolve each mined competitor's Meta page (and our own).
  // Pick the page whose Instagram handle matches the domain, or whose name equals the brand's; then the most-liked.
  // A looser match picked the Toronto Maple Leafs for "Maple". Stage 2 also checks the page's ads link to the brand's domain.
  const resolvePage = async (name: string, domain: string | null) => {
    const r = await tryTool<any>("scrapecreators:v1/facebook/adLibrary/search/companies", { query: name }, c);
    const hits: any[] = r?.searchResults || [];
    const dRoot = domain ? nameKey(domain.split(".")[0]) : "";
    const score = (h: any) => {
      const ig = nameKey(h.ig_username || ""), nm = nameKey(h.name || "");
      if (dRoot && (ig === dRoot || ig === nameKey(domain || ""))) return 3; // handle = domain, e.g. loman.ai
      if (nm === nameKey(name)) return 2;
      return 0;
    };
    const ok = hits.map((h) => ({ h, s: score(h) })).filter((x) => x.s > 0);
    ok.sort((a, b) => b.s - a.s || Number(b.h.likes || 0) - Number(a.h.likes || 0));
    const h = ok[0]?.h;
    return h ? { page_id: String(h.page_id), page_name: String(h.name || name), ig: h.ig_username || null } : null;
  };

  const rows: any[] = [];
  const pinned = (self.profile as any)?.meta_page_id;
  const selfPage = pinned ? { page_id: String(pinned), page_name: String((self.profile as any)?.meta_page_name || self.name), ig: null } : await resolvePage(self.name, self.domain);
  rows.push({ name: self.name, domain: self.domain, kind: "self", rank: 0, selected: true, why: "the brand itself", meta_page_id: selfPage?.page_id ?? null, meta_page_name: selfPage?.page_name ?? null, ig_username: selfPage?.ig ?? null, evidence: [] });

  await pool(mined, 3, async (x, i) => {
    const g = x.meta_key ? groups.get(String(x.meta_key)) : undefined;
    let page = g?.page_id ? { page_id: g.page_id, page_name: g.page_name, ig: null as string | null } : null;
    if (!page) page = await resolvePage(x.name, x.domain);
    const ev = [g ? { source: "meta_keyword_ads", note: `${g.ads} active ads for: ${[...g.queries].join("; ")}` } : null, x.evidence ? { source: "model", note: String(x.evidence) } : null].filter(Boolean);
    rows[i + 1] = { name: x.name, domain: x.domain || null, kind: "direct", rank: i + 1, selected: true, why: x.why || null, meta_page_id: page?.page_id ?? null, meta_page_name: page?.page_name ?? null, ig_username: page?.ig ?? null, evidence: ev };
  });
  // the rest are kept for reference, not mined
  for (const x of [...ordered.slice(c.caps.competitors), ...list.filter((y) => y.kind === "adjacent")]) {
    rows.push({ name: x.name, domain: x.domain || null, kind: x.kind === "adjacent" ? "adjacent" : "direct", rank: rows.length, selected: false, why: x.why || null, meta_page_id: null, meta_page_name: null, ig_username: null, evidence: x.evidence ? [{ source: "model", note: String(x.evidence) }] : [] });
  }
  const clean = rows.filter(Boolean);
  if (clean.length) await getDb().insertInto("competitors").values(clean.map((r) => ({ ...r, run_id: c.run.id, evidence: JSON.stringify(r.evidence) }))).execute();
  return {
    advertisers_seen: advertisers.length,
    mined: clean.filter((r) => r.selected && r.kind !== "self").map((r) => `${r.name}${r.meta_page_id ? "" : " (no Meta page)"}`),
    self_page: selfPage?.page_name ?? null,
    others: clean.filter((r) => !r.selected).map((r) => `${r.name} (${r.kind})`),
  };
}
