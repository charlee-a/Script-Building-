// Stage 0. Product URL (+ brief + brand profile) -> product dossier. Claims are kept only with their source page,
// and each claim quote is checked word for word against that page.
import { chatJSON } from "../llm";
import { tool, tryTool } from "../graphed";
import { getDb } from "../db/index";
import type { Ctx } from "./ctx";
import { clip, host, isVerbatim, dedupeBy } from "./util";

const KEY_PAGE = /pricing|price|how-it-works|how|features|product|case|customer|stories|testimonial|reviews|faq|about|demo|integrations|solutions|industries/i;

export async function intake(c: Ctx) {
  const url = c.run.product_url;
  const site = host(url);
  // 1. Find a few key pages on the site (pricing, how it works, case studies, FAQ).
  const found = await tryTool<any>("serper:search", { q: `site:${site}`, num: 20 }, c);
  const extra = dedupeBy(
    ((found?.organic || []) as any[]).map((o) => String(o.link || "")).filter((l) => host(l) === site && l !== url && KEY_PAGE.test(new URL(l).pathname)),
    (l) => l.replace(/[#?].*$/, "").replace(/\/$/, ""),
  ).slice(0, 5);
  // 2. Fetch page text.
  const res = await tool<any>("exa:contents", { urls: [url, ...extra] }, c);
  const pages = ((res?.results || []) as any[]).map((r) => ({ url: String(r.url || r.id), title: r.title || "", text: String(r.text || "") })).filter((p) => p.text.length > 200);
  if (!pages.length) throw new Error(`No readable text at ${url}`);
  await c.log(`read ${pages.length} pages`, pages.map((p) => ({ url: p.url, chars: p.text.length })));

  const brief = c.run.brief || {};
  const profile = c.brand.profile || {};
  const corpus = pages.map((p, i) => `=== P${i + 1} ${p.url}\n${p.title}\n${clip(p.text, 9000)}`).join("\n\n");

  const out = await chatJSON<any>({
    meter: c.meter,
    label: "dossier",
    system:
      "You are the research lead at a performance-creative agency. You read a product's own website and write a factual product dossier that later stages (competitor research, Schwartz diagnosis, scripts) rely on. Never invent facts, numbers, testimonials or prices: if something isn't on the pages or in the brief, put it in `unknowns`. Return only JSON.",
    user: `# BRAND\n${c.brand.name} (${c.brand.domain || site})\n# BRAND PROFILE (agency notes; claims we can't make win over the site)\n${JSON.stringify(profile)}\n# BRIEF FROM THE USER (wins over the site where they differ)\n${JSON.stringify(brief)}\n# WEBSITE PAGES\n${corpus}

TASK: Write the product dossier.
- performances: what the product DOES, as "Because [feature] -> you [result]" pairs (5-12), each with the page id it came from.
- claims: every stat, testimonial, guarantee or performance claim on the pages. "quote" must be copied word for word from one page (one continuous span, 5-40 words); give its page id.
- icp: 1-3 buyer groups, each with their situation and the words they'd use for the problem.
- end_customer: if the buyer serves their own customers (B2B2C), who those are; else null.
- Search phrases for later stages, written the way buyers and advertisers talk, not brand jargon:
  - meta_ad_queries: 4-5 phrases competitors' Facebook ads would contain (category + problem words, e.g. "ai phone answering restaurant").
  - web_competitor_queries: 2 queries that would find competing products on the web.
  - problem_phrases / desire_phrases: 4-6 each, in the ICP's words (used for TikTok, YouTube, Instagram and Reddit searches).
- end_customer_place_query: only when the ICP are local businesses whose public Google reviews would show the problem from their customers' side (e.g. "pizza restaurant Chicago"); else null.
- cant_claim: claims the brand profile forbids, plus any site claim that looks risky to repeat in ads (unsubstantiated superlatives, health or income claims).
Return JSON:
{"product_name":"","one_liner":"","category":"","how_it_works":"2-3 sentences","performances":[{"feature":"","result":"","page":"P1"}],"claims":[{"quote":"","kind":"stat|testimonial|guarantee|claim","page":"P1"}],"offer":{"price":null,"trial":null,"guarantee":null,"setup":null,"other":null},"icp":[{"who":"","situation":"","their_words":[""]}],"end_customer":null,"known_competitors":[""],"meta_ad_queries":[""],"web_competitor_queries":[""],"problem_phrases":[""],"desire_phrases":[""],"end_customer_place_query":null,"cant_claim":[""],"unknowns":[""]}`,
  });

  // Keep page URLs, and keep only claims that really are on the page they cite.
  const pageOf = (id: string) => pages[Number(String(id || "").replace(/\D/g, "")) - 1];
  const claims = (out.claims || []).map((cl: any) => {
    const p = pageOf(cl.page);
    return { ...cl, source_url: p?.url || null, verified: !!p && isVerbatim(cl.quote || "", p.text) };
  });
  const dropped = claims.filter((x: any) => !x.verified).length;
  const dossier = {
    ...out,
    performances: (out.performances || []).map((x: any) => ({ ...x, source_url: pageOf(x.page)?.url || null })),
    claims: claims.filter((x: any) => x.verified),
    known_competitors: dedupeBy([...(brief.competitors || []), ...(out.known_competitors || [])].map(String).filter(Boolean), (s) => s.toLowerCase()),
    pages: pages.map((p) => ({ url: p.url, title: p.title, chars: p.text.length })),
  };
  if (dropped) await c.log(`dropped ${dropped} claims that weren't word for word on their page`, null, "warn");
  await getDb().updateTable("runs").set({ dossier: JSON.stringify(dossier) }).where("id", "=", c.run.id).execute();
  c.run.dossier = dossier;
  return { pages: pages.length, performances: dossier.performances.length, claims: dossier.claims.length, claims_dropped: dropped, category: dossier.category };
}
