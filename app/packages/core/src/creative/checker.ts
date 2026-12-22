// Deterministic checks on a script (no LLM): timing, pace, tension rules (story-structure §1.3), crisis placement,
// brand words, and numbers that aren't in the evidence. Errors fail the script; warnings are shown to the user.

export type Finding = { level: "error" | "warn" | "info"; rule: string; text: string };
export type Beat = { t0: number; t1: number; marker?: string; tension?: string; vo?: string; on_screen?: string; visual?: string; sfx_music?: string };

export const WORDS_PER_SECOND = 2.6; // conversational VO

/** Words actually spoken: drops speaker labels ("OWNER (to camera):"), stage directions in () and placeholders in []. */
export const spoken = (s = "") => String(s).replace(/\[[^\]]*\]/g, " ").replace(/\([^)]*\)/g, " ").replace(/\b[A-Z][A-Z0-9 .'’-]{1,30}:/g, " ");
const words = (s = "") => (spoken(s).match(/[A-Za-z0-9$%'’-]+/g) || []).length;

/** Numbers that carry a claim: percentages, money, multipliers, and plain figures. */
function claimNumbers(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(\$\s?\d[\d,.]*\s?[kKmM]?|\d[\d,.]*\s?%|\d[\d,.]*\s?(?:x|×)(?![a-z])|\b\d[\d,.]*\b)/g)) out.push(m[0]);
  return out;
}
const normNum = (s: string) => s.replace(/[\s,$]/g, "").replace(/×/g, "x").toLowerCase();

export function checkBeats(beats: Beat[], lengthS: number, opts: { evidenceText: string; neverSay?: string[]; awareness?: string; brandNames?: string[]; label?: string }): Finding[] {
  const f: Finding[] = [];
  const tag = opts.label ? `${opts.label}: ` : "";
  if (!beats.length) return [{ level: "error", rule: "empty", text: `${tag}no beats` }];
  const b = [...beats].map((x) => ({ ...x, t0: Number(x.t0), t1: Number(x.t1) })).sort((a, c) => a.t0 - c.t0);
  const end = Math.max(...b.map((x) => x.t1));
  if (Math.abs(end - lengthS) > Math.max(2, lengthS * 0.1)) f.push({ level: "warn", rule: "length", text: `${tag}beats run to ${end}s for a ${lengthS}s ad` });
  const vo = b.map((x) => x.vo || "").join(" ");
  const wps = words(vo) / Math.max(1, end);
  if (wps > 3.3) f.push({ level: "error", rule: "pace", text: `${tag}${words(vo)} spoken words in ${end}s (${wps.toFixed(1)}/s): too fast to say. Cut to about ${Math.round(end * WORDS_PER_SECOND)}.` });
  else if (wps > 2.9) f.push({ level: "warn", rule: "pace", text: `${tag}${wps.toFixed(1)} words/s is fast; about ${Math.round(end * WORDS_PER_SECOND)} words fits ${end}s.` });

  // tension (story-structure §1.3)
  const dur = (x: Beat) => Math.max(0, x.t1 - x.t0);
  const down = (x: Beat) => /▼|below|down/i.test(String(x.tension || ""));
  const total = b.reduce((a, x) => a + dur(x), 0) || 1;
  const upShare = b.filter((x) => !down(x)).reduce((a, x) => a + dur(x), 0) / total;
  if (upShare < 0.75) f.push({ level: "warn", rule: "tension", text: `${tag}${Math.round(upShare * 100)}% of runtime is above the line (rule: at least 75%)` });
  for (let i = 1; i < b.length; i++) if (down(b[i]) && down(b[i - 1])) f.push({ level: "warn", rule: "tension", text: `${tag}two ▼ beats in a row at ${b[i - 1].t0}s and ${b[i].t0}s` });
  if (lengthS <= 60) {
    for (const x of b) {
      const allowed = /breath|realization|realisation|dip|resolution|cta/i.test(String(x.marker || ""));
      if (down(x) && dur(x) > 2.5 && !allowed) f.push({ level: "warn", rule: "tension", text: `${tag}▼ beat at ${x.t0}s lasts ${dur(x)}s (max about 2s except the post-crisis breath and the resolution)` });
    }
  }
  // crisis placement (30s+)
  if (lengthS >= 30) {
    const crisis = b.find((x) => /crisis/i.test(String(x.marker || "")));
    if (!crisis) f.push({ level: "warn", rule: "crisis", text: `${tag}no beat is marked as the crisis` });
    else {
      const pos = crisis.t0 / end;
      if (pos < 0.5 || pos > 0.8) f.push({ level: "warn", rule: "crisis", text: `${tag}crisis starts at ${Math.round(pos * 100)}% of runtime (aim for about 55-75%)` });
    }
  }
  // words the brand never says
  const all = b.map((x) => `${x.vo || ""} ${x.on_screen || ""}`).join(" ").toLowerCase();
  for (const w of opts.neverSay || []) if (w && all.includes(w.toLowerCase())) f.push({ level: "error", rule: "never-say", text: `${tag}uses a word the brand never says: "${w}"` });
  for (const w of ["#1", "number one", "guaranteed", "best in the world", "100%"]) if (all.includes(w)) f.push({ level: "warn", rule: "superlative", text: `${tag}"${w}" needs substantiation or should go` });
  // numbers vs evidence
  const ev = normNum(opts.evidenceText);
  for (const x of b) {
    for (const n of claimNumbers(`${x.vo || ""} ${x.on_screen || ""}`)) {
      const key = normNum(n);
      if (!key || ev.includes(key)) continue;
      const claimy = /[%$x×]|k$|m$/i.test(n);
      f.push({ level: claimy ? "error" : "warn", rule: "number", text: `${tag}"${n}" at ${x.t0}s isn't in the research or the brand's claims${claimy ? "" : " (fine if it's a story detail, not a claim)"}` });
    }
  }
  // product entry vs awareness (story-structure §5.2)
  if (opts.brandNames?.length) {
    const first = b.find((x) => opts.brandNames!.some((nm) => nm && `${x.vo || ""} ${x.on_screen || ""} ${x.visual || ""}`.toLowerCase().includes(nm.toLowerCase())));
    const aw = String(opts.awareness || "");
    if (first && /L5|L4/.test(aw) && first.t0 / end < 0.45) f.push({ level: "warn", rule: "product-entry", text: `${tag}the brand appears at ${first.t0}s (${Math.round((first.t0 / end) * 100)}%); for ${aw} audiences it should enter after the crisis` });
  }
  return f;
}

export const hasErrors = (f: Finding[]) => f.some((x) => x.level === "error");
