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
    // Streamed: long answers otherwise hit the proxy's gateway timeout (504) before the model finishes.
    stream: true,
    stream_options: { include_usage: true },
    usage: { include: true },
    ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
  };
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${g.openRouter.baseUrl()}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${g.token}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(600_000),
      });
      if (!res.ok || !res.body) {
        const t = await res.text();
        const err: any = new Error(`${opts.label}: LLM ${res.status} ${t.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 300)}`);
        if (!(res.status >= 500 || res.status === 429)) err.fatal = true;
        throw err;
      }
      const { text, usage } = await readStream(res.body, opts.label);
      opts.meter.llm_in += usage.prompt_tokens || 0;
      opts.meter.llm_out += usage.completion_tokens || 0;
      opts.meter.llm_usd += ((usage.prompt_tokens || 0) * pin + (usage.completion_tokens || 0) * pout) / 1e6;
      return parseJSON(text, opts.label);
    } catch (e: any) {
      lastErr = e;
      if (e?.fatal) throw e;
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
  throw lastErr;
}

/** Reads an OpenAI-compatible SSE stream: concatenated content plus the usage from the final chunk. */
async function readStream(stream: ReadableStream<Uint8Array>, label: string): Promise<{ text: string; usage: any }> {
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let buf = "", text = "", usage: any = {}, finish = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") continue;
      try {
        const j = JSON.parse(data);
        if (j.error) throw Object.assign(new Error(`${label}: LLM stream error ${JSON.stringify(j.error).slice(0, 300)}`), { fatal: false });
        text += j.choices?.[0]?.delta?.content || "";
        finish = j.choices?.[0]?.finish_reason || finish;
        if (j.usage) usage = j.usage;
      } catch (e: any) {
        if (String(e?.message || "").includes("stream error")) throw e;
      }
    }
  }
  if (finish === "length") throw Object.assign(new Error(`${label}: the answer hit the token limit`), { fatal: true });
  return { text, usage };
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
