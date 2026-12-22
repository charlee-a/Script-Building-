// Graphed client + metered tool calls. Every call is counted on the run's meter and logged.
import { Graphed } from "@graphed-inc/sdk";
import { checkCap, type Meter } from "./llm";

let client: Graphed | undefined;
export function graphed(): Graphed {
  client ??= new Graphed();
  return client;
}

/** Credits per call (1 credit = $0.01), from `graphed tools catalog` on 21 Dec 2026. Per-second and per-page refs are computed in tool(). */
const FLAT: Record<string, number> = {
  scrapecreators: 0.2162,
  "serper:": 0.115,
  "exa:search": 0.805,
  "exa:findSimilar": 0.805,
  "exa:contents": 0.115, // per page
  "leadmagic:companies.competitors-search": 5,
  "dataforseo:google_trends.explore.live": 1.265,
};
export function estimateCredits(ref: string, body: any, result?: any): number {
  if (ref === "graphed:transcription") return 0.14375 * Number(result?.duration_seconds || 0);
  if (ref === "exa:contents") return 0.115 * Math.max(1, (body?.urls || body?.ids || []).length);
  if (ref.startsWith("scrapecreators:")) return FLAT.scrapecreators;
  if (ref.startsWith("serper:")) return FLAT["serper:"];
  return FLAT[ref] ?? 1;
}

export type ToolCtx = { meter: Meter; log?: (msg: string, data?: any) => Promise<void> | void };

export class ToolError extends Error {
  constructor(public ref: string, message: string) {
    super(`${ref}: ${message}`);
  }
}

/** Run one Graphed tool and return its JSON result. Throws ToolError; callers decide whether a failure is fatal. */
export async function tool<T = any>(ref: string, body: any, ctx: ToolCtx, timeoutSeconds = 180): Promise<T> {
  checkCap(ctx.meter);
  ctx.meter.tool_calls += 1;
  let out: any;
  for (let attempt = 1; ; attempt++) {
    try {
      out = await graphed().tools.run(ref, body, { timeoutSeconds });
      break;
    } catch (e: any) {
      const msg = String(e?.message || e);
      // one retry for network blips ("fetch failed", resets); provider errors are not retried
      if (attempt < 2 && /fetch failed|ECONNRESET|ETIMEDOUT|socket|network|502|503|504/i.test(msg)) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      ctx.meter.tool_credits += estimateCredits(ref, body);
      throw new ToolError(ref, msg.slice(0, 300));
    }
  }
  if (typeof out === "string") {
    try {
      out = JSON.parse(out);
    } catch {
      /* keep text */
    }
  }
  ctx.meter.tool_credits += estimateCredits(ref, body, out);
  if (out && typeof out === "object" && out.success === false) throw new ToolError(ref, String(out.message || out.error || "success=false").slice(0, 300));
  return out as T;
}

/** Like tool(), but returns null on failure and logs it. For best-effort enrichment calls. */
export async function tryTool<T = any>(ref: string, body: any, ctx: ToolCtx, timeoutSeconds = 180): Promise<T | null> {
  try {
    return await tool<T>(ref, body, ctx, timeoutSeconds);
  } catch (e: any) {
    if (e?.constructor?.name === "CapError") throw e;
    await ctx.log?.(`tool failed: ${String(e?.message || e).slice(0, 200)}`, { ref, body });
    return null;
  }
}

/** Run async fns with a concurrency limit (tool calls are slow; the free sandbox is small). */
export async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k], k);
    }
  });
  await Promise.all(workers);
  return out;
}
