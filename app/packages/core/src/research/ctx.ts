// What every stage gets: the run, its brand, the cost meter, the caps, and a logger that writes to run_log.
import { getDb } from "../db/index";
import type { Caps, BrandProfile, Brief } from "../db/types";
import type { Meter } from "../llm";
import type { ToolCtx } from "../graphed";

export const DEFAULT_CAPS: Caps = {
  competitors: 6, // direct competitors mined (plus the brand itself)
  adPagesPerBrand: 2, // Meta company/ads pages per brand (about 30 ads a page)
  transcribePerBrand: 4, // winning video ads transcribed per brand
  transcribeTotal: 24,
  organicQueries: 3, // per platform
  medianCreators: 12, // creators whose recent posts we fetch for the outlier score
  outlierMin: 5, // views / creator median
  organicTranscripts: 8,
  redditQueries: 4,
  redditThreads: 6,
  reviewPages: 4,
  commentPosts: 4,
  whisperMaxSeconds: 120, // Whisper fallback only for ads up to this long (0.14 credits/s)
  usdCap: 8, // whole run: LLM + tools
  concepts: 10,
  autopilotPicks: 3,
  defaultLengths: [30],
  reviseLoops: 2,
};

export type Run = {
  id: string; brand_id: string; product_url: string; brief: Brief; mode: string; status: string; stage: string;
  stages: Record<string, any>; dossier: any; diagnosis?: any; usage: any; caps: Partial<Caps>;
};
export type Brand = { id: string; name: string; domain: string | null; profile: BrandProfile };

export type Ctx = ToolCtx & {
  run: Run;
  brand: Brand;
  caps: Caps;
  stage: string;
  meter: Meter;
  log: (msg: string, data?: any, level?: "info" | "warn" | "error") => Promise<void>;
};

export function makeLogger(runId: string, getStage: () => string, echo = false) {
  return async (msg: string, data?: any, level: "info" | "warn" | "error" = "info") => {
    if (echo) console.log(`[${getStage()}] ${msg}`);
    await getDb()
      .insertInto("run_log")
      .values({ run_id: runId, stage: getStage(), level, msg: msg.slice(0, 2000), data: data === undefined ? null : JSON.stringify(data).slice(0, 20000) })
      .execute();
  };
}
