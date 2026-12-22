import type { ColumnType, Generated } from "kysely";

// jsonb columns: written as JSON strings, read back parsed by pg.
type Json<T = any> = ColumnType<T, string | undefined, string>;
type Ts = ColumnType<Date, Date | string | undefined, Date | string>;
type NTs = ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;

export interface BrandsTable {
  id: string;
  name: string;
  domain: string | null;
  profile: Json<BrandProfile>;
  schedule: ColumnType<BrandSchedule | null, string | null | undefined, string | null>;
  created_at: Ts;
  updated_at: Ts;
}
export type BrandSchedule = { cadence: "off" | "weekly" | "biweekly" | "monthly"; mode: "autopilot" | "guided"; product_url: string; lengths?: number[]; last_run_at?: string | null; last_run_id?: string | null };
export type BrandProfile = { voice?: string; cant_claim?: string[]; never_say?: string[]; winners?: string[]; losers?: string[]; notes?: string };

export interface RunsTable {
  id: string;
  brand_id: string;
  product_url: string;
  brief: Json<Brief>;
  mode: ColumnType<string, string | undefined, string>;
  status: ColumnType<string, string | undefined, string>;
  stage: ColumnType<string, string | undefined, string>;
  stages: Json<Record<string, StageState>>;
  dossier: ColumnType<any | null, string | null | undefined, string | null>;
  diagnosis: ColumnType<any | null, string | null | undefined, string | null>;
  usage: Json<RunUsage>;
  caps: Json<Partial<Caps>>;
  lease_owner: string | null;
  lease_until: NTs;
  error: string | null;
  created_by: string | null;
  created_at: Ts;
  updated_at: Ts;
}
export type Brief = { offer?: string; price?: string; target?: string; competitors?: string[]; angles_tried?: string[]; country?: string; notes?: string };
export type StageState = { status: "running" | "done" | "error"; started_at?: string; finished_at?: string; summary?: any; error?: string };
export type RunUsage = { llm_usd?: number; llm_in?: number; llm_out?: number; tool_credits?: number; tool_calls?: number };
export type Caps = {
  competitors: number; adPagesPerBrand: number; transcribePerBrand: number; transcribeTotal: number;
  organicQueries: number; medianCreators: number; outlierMin: number; organicTranscripts: number;
  redditQueries: number; redditThreads: number; reviewPages: number; commentPosts: number; whisperMaxSeconds: number;
  usdCap: number;
  concepts: number; // concepts generated at checkpoint 2
  autopilotPicks: number; // concepts autopilot scripts
  defaultLengths: number[]; // lengths scripted per chosen concept when none are given
  reviseLoops: number; // automatic QA revisions per script
};

export interface RunLogTable {
  id: Generated<number>;
  run_id: string;
  at: Ts;
  stage: string;
  level: ColumnType<string, string | undefined, string>;
  msg: string;
  data: ColumnType<any | null, string | null | undefined, string | null>;
}

export interface CompetitorsTable {
  id: Generated<number>;
  run_id: string;
  name: string;
  domain: string | null;
  kind: ColumnType<string, string | undefined, string>;
  rank: number | null;
  selected: ColumnType<boolean, boolean | undefined, boolean>;
  why: string | null;
  meta_page_id: string | null;
  meta_page_name: string | null;
  ig_username: string | null;
  evidence: Json<{ source: string; ref?: string; note?: string }[]>;
}

export interface AdsTable {
  id: Generated<number>;
  run_id: string;
  competitor_id: number | null;
  platform: string;
  ad_id: string;
  page_name: string | null;
  url: string | null;
  started_at: NTs;
  ended_at: NTs;
  days_running: number | null;
  is_active: boolean | null;
  variants: number | null;
  format: string | null;
  body: string | null;
  title: string | null;
  cta: string | null;
  link_url: string | null;
  video_url: string | null;
  tier: string | null;
  score: number | null;
  transcript: string | null;
  transcript_source: string | null;
  duration_s: number | null;
  relevance: number | null;
  lead_bucket: string | null;
}

export interface OrganicPostsTable {
  id: Generated<number>;
  run_id: string;
  platform: string;
  post_id: string;
  url: string;
  creator: string | null;
  query: string | null;
  caption: string | null;
  views: ColumnType<number | null, number | null | undefined, number | null>;
  likes: ColumnType<number | null, number | null | undefined, number | null>;
  comments: ColumnType<number | null, number | null | undefined, number | null>;
  posted_at: NTs;
  duration_s: number | null;
  relevant: boolean | null;
  creator_median: number | null;
  outlier: number | null;
  kept: ColumnType<boolean, boolean | undefined, boolean>;
  transcript: string | null;
}

export interface VocQuotesTable {
  id: string;
  run_id: string;
  source_type: string;
  source_url: string;
  quote: string;
  speaker: string | null;
  tags: Json<string[]>;
  intensity: ColumnType<number, number | undefined, number>;
  why: string | null;
}

export interface PatternsTable {
  id: Generated<number>;
  created_at: Ts;
  run_id: string | null;
  brand_id: string | null;
  niche: string;
  source_type: string;
  source_url: string;
  advertiser: string | null;
  days_running: number | null;
  outlier: number | null;
  format: string | null;
  length_s: number | null;
  data: Json;
}

export interface ConceptsTable {
  id: Generated<number>;
  run_id: string;
  n: number;
  data: Json;
  judge: ColumnType<any | null, string | null | undefined, string | null>;
  total: number | null;
  chosen: ColumnType<boolean, boolean | undefined, boolean>;
  lengths: ColumnType<number[] | null, string | null | undefined, string | null>;
}

export interface ScriptsTable {
  id: Generated<number>;
  created_at: Ts;
  updated_at: Ts;
  run_id: string;
  concept_id: number;
  length_s: number;
  version: ColumnType<number, number | undefined, number>;
  data: Json;
  checks: Json<any[]>;
  qa: ColumnType<any | null, string | null | undefined, string | null>;
  passed: boolean | null;
  note: string | null;
  history: Json<any[]>;
}

export interface DeliveriesTable {
  id: Generated<number>;
  created_at: Ts;
  run_id: string;
  script_id: number | null;
  kind: string;
  target: string | null;
  status: ColumnType<string, string | undefined, string>;
  url: string | null;
  title: string | null;
  body: string | null;
  data: Json;
}

// The single source of truth for table types.
export interface Database {
  brands: BrandsTable;
  runs: RunsTable;
  run_log: RunLogTable;
  competitors: CompetitorsTable;
  ads: AdsTable;
  organic_posts: OrganicPostsTable;
  voc_quotes: VocQuotesTable;
  patterns: PatternsTable;
  concepts: ConceptsTable;
  scripts: ScriptsTable;
  deliveries: DeliveriesTable;
}
