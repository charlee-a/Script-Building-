// One OpenAI-compatible chat call with JSON output, retries and cost tracking (pattern from eveoy-script-studio).
// Hosted and under `graphed dev run`, it goes through Graphed's OpenRouter proxy; no separate key.
import { z } from "zod";
import { envSlice } from "./config";
import { graphed } from "./graphed";

const llmEnv = () =>
  envSlice(
    z.object({
      LLM_MODEL: z.string().default("anthropic/claude-opus-5.5"), // strategy and writing
      LLM_MODEL_FAST: z.string().default("anthropic/claude-sonnet-5.5"), // triage and extraction
      LLM_PRICE_IN: z.coerce.number().default(4), // USD per 1M tokens, LLM_MODEL
      LLM_PRICE_OUT: z.coerce.number().default(20),
      LLM_FAST_PRICE_IN: z.coerce.number().default(2),
      LLM_FAST_PRICE_OUT: z.coerce.number().default(10),
    }),
  );

export type Tier = "smart" | "fast";
export type Meter = { llm_usd: number; llm_in: number; llm_out: number; tool_credits: number; tool_calls: number; cap_usd: number };

export function newMeter(cap_usd = 8, start: Partial<Meter> = {}): Meter {
  return { llm_usd: 0, llm_in: 0, llm_out: 0, tool_credits: 0, tool_calls: 0, ...start, cap_usd };
}
/** Total spend in USD: LLM plus tools (1 Graphed credit = $0.01). */
export const spentUsd = (m: Meter) => m.llm_usd + m.tool_credits / 100;

export class CapError extends Error {}
export function checkCap(m: Meter) {
  if (spentUsd(m) >= m.cap_usd) throw new CapError(`Run cost cap reached ($${spentUsd(m).toFixed(2)} of $${m.cap_usd})`);
}

export async function chatJSON<T = any>(opts: { system: string; user: string; meter: Meter; label: string; tier?: Tier; maxTokens?: number }): Promise<T> {
  checkCap(opts.meter);
  const env = llmEnv();
  const smart = (opts.tier || "smart") === "smart";
  const model = smart ? env.LLM_MODEL : env.LLM_MODEL_FAST;
  const [pin, pout] = smart ? [env.LLM_PRICE_IN, env.LLM_PRICE_OUT] : [env.LLM_FAST_PRICE_IN, env.LLM_FAST_PRICE_OUT];
  const g = graphed();
  const body = {
    model,
    messages: [
      { role: "system", content: opts.system },
      { role: "user", content: opts.user },
    ],
    response_format: { type: "json_object" },
    ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
  };
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${g.openRouter.baseUrl()}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${g.token}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(300_000),
      });
      if (!res.ok) {
        const t = await res.text();
        const err: any = new Error(`${opts.label}: LLM ${res.status} ${t.slice(0, 400)}`);
        if (!(res.status >= 500 || res.status === 429)) err.fatal = true;
        throw err;
      }
      const j: any = await res.json();
      const u = j.usage || {};
      opts.meter.llm_in += u.prompt_tokens || 0;
      opts.meter.llm_out += u.completion_tokens || 0;
      opts.meter.llm_usd += ((u.prompt_tokens || 0) * pin + (u.completion_tokens || 0) * pout) / 1e6;
      const text: string = j.choices?.[0]?.message?.content || "";
      return parseJSON(text, opts.label);
    } catch (e: any) {
      lastErr = e;
      if (e?.fatal) throw e;
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  throw lastErr;
}

export function parseJSON(text: string, label = "llm"): any {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const m = t.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error(`${label}: model did not return JSON`);
  }
}
