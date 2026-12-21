import { Kysely, sql } from "kysely";

// Script Builder schema. A run is one pass of the pipeline for one product of one brand.
// Research stages (0-4) write evidence rows (competitors, ads, organic_posts, voc_quotes), each keeping its source.
export async function up(db: Kysely<unknown>): Promise<void> {
  const ts = (_n: string) => (c: any) => c.notNull().defaultTo(sql`now()`);
  await db.schema
    .createTable("brands")
    .addColumn("id", "text", (c) => c.primaryKey())
    .addColumn("name", "text", (c) => c.notNull())
    .addColumn("domain", "text")
    // voice, claims we can't make, past winners/losers, notes
    .addColumn("profile", "jsonb", (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn("created_at", "timestamptz", ts("created_at"))
    .addColumn("updated_at", "timestamptz", ts("updated_at"))
    .execute();

  await db.schema
    .createTable("runs")
    .addColumn("id", "text", (c) => c.primaryKey())
    .addColumn("brand_id", "text", (c) => c.notNull().references("brands.id").onDelete("cascade"))
    .addColumn("product_url", "text", (c) => c.notNull())
    .addColumn("brief", "jsonb", (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn("mode", "text", (c) => c.notNull().defaultTo("guided")) // guided | autopilot
    .addColumn("status", "text", (c) => c.notNull().defaultTo("queued")) // queued | running | checkpoint | done | error
    .addColumn("stage", "text", (c) => c.notNull().defaultTo("intake"))
    .addColumn("stages", "jsonb", (c) => c.notNull().defaultTo(sql`'{}'::jsonb`)) // per stage: status, summary, timings
    .addColumn("dossier", "jsonb")
    .addColumn("usage", "jsonb", (c) => c.notNull().defaultTo(sql`'{}'::jsonb`)) // llm_usd, tool_credits, calls
    .addColumn("caps", "jsonb", (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .addColumn("lease_owner", "text")
    .addColumn("lease_until", "timestamptz")
    .addColumn("error", "text")
    .addColumn("created_by", "text")
    .addColumn("created_at", "timestamptz", ts("created_at"))
    .addColumn("updated_at", "timestamptz", ts("updated_at"))
    .execute();
  await db.schema.createIndex("runs_status_idx").on("runs").columns(["status", "created_at"]).execute();

  await db.schema
    .createTable("run_log")
    .addColumn("id", "bigserial", (c) => c.primaryKey())
    .addColumn("run_id", "text", (c) => c.notNull().references("runs.id").onDelete("cascade"))
    .addColumn("at", "timestamptz", ts("at"))
    .addColumn("stage", "text", (c) => c.notNull())
    .addColumn("level", "text", (c) => c.notNull().defaultTo("info"))
    .addColumn("msg", "text", (c) => c.notNull())
    .addColumn("data", "jsonb")
    .execute();
  await db.schema.createIndex("run_log_run_idx").on("run_log").columns(["run_id", "id"]).execute();

  await db.schema
    .createTable("competitors")
    .addColumn("id", "bigserial", (c) => c.primaryKey())
    .addColumn("run_id", "text", (c) => c.notNull().references("runs.id").onDelete("cascade"))
    .addColumn("name", "text", (c) => c.notNull())
    .addColumn("domain", "text")
    .addColumn("kind", "text", (c) => c.notNull().defaultTo("direct")) // self | direct | adjacent
    .addColumn("rank", "integer")
    .addColumn("selected", "boolean", (c) => c.notNull().defaultTo(true))
    .addColumn("why", "text")
    .addColumn("meta_page_id", "text")
    .addColumn("meta_page_name", "text")
    .addColumn("ig_username", "text")
    .addColumn("evidence", "jsonb", (c) => c.notNull().defaultTo(sql`'[]'::jsonb`)) // [{source, ref, note}]
    .execute();

  await db.schema
    .createTable("ads")
    .addColumn("id", "bigserial", (c) => c.primaryKey())
    .addColumn("run_id", "text", (c) => c.notNull().references("runs.id").onDelete("cascade"))
    .addColumn("competitor_id", "bigint", (c) => c.references("competitors.id").onDelete("cascade"))
    .addColumn("platform", "text", (c) => c.notNull()) // meta | tiktok
    .addColumn("ad_id", "text", (c) => c.notNull())
    .addColumn("page_name", "text")
    .addColumn("url", "text")
    .addColumn("started_at", "timestamptz")
    .addColumn("ended_at", "timestamptz")
    .addColumn("days_running", "integer")
    .addColumn("is_active", "boolean")
    .addColumn("variants", "integer") // max(collation_count, same-copy group size)
    .addColumn("format", "text") // VIDEO | IMAGE | DCO | CAROUSEL
    .addColumn("body", "text")
    .addColumn("title", "text")
    .addColumn("cta", "text")
    .addColumn("link_url", "text")
    .addColumn("video_url", "text")
    .addColumn("tier", "text") // strong (60+ days) | winner (30+) | null
    .addColumn("score", "real")
    .addColumn("transcript", "text")
    .addColumn("transcript_source", "text")
    .addColumn("duration_s", "real")
    .addUniqueConstraint("ads_run_platform_ad_uq", ["run_id", "platform", "ad_id"])
    .execute();

  await db.schema
    .createTable("organic_posts")
    .addColumn("id", "bigserial", (c) => c.primaryKey())
    .addColumn("run_id", "text", (c) => c.notNull().references("runs.id").onDelete("cascade"))
    .addColumn("platform", "text", (c) => c.notNull()) // tiktok | youtube | instagram
    .addColumn("post_id", "text", (c) => c.notNull())
    .addColumn("url", "text", (c) => c.notNull())
    .addColumn("creator", "text")
    .addColumn("query", "text")
    .addColumn("caption", "text")
    .addColumn("views", "bigint")
    .addColumn("likes", "bigint")
    .addColumn("comments", "bigint")
    .addColumn("posted_at", "timestamptz")
    .addColumn("duration_s", "real")
    .addColumn("relevant", "boolean")
    .addColumn("creator_median", "real")
    .addColumn("outlier", "real")
    .addColumn("kept", "boolean", (c) => c.notNull().defaultTo(false))
    .addColumn("transcript", "text")
    .addUniqueConstraint("organic_run_platform_post_uq", ["run_id", "platform", "post_id"])
    .execute();

  await db.schema
    .createTable("voc_quotes")
    .addColumn("id", "text", (c) => c.primaryKey()) // <run>-Q001
    .addColumn("run_id", "text", (c) => c.notNull().references("runs.id").onDelete("cascade"))
    .addColumn("source_type", "text", (c) => c.notNull()) // reddit | review | comment | end_customer_review
    .addColumn("source_url", "text", (c) => c.notNull())
    .addColumn("quote", "text", (c) => c.notNull())
    .addColumn("speaker", "text") // icp | end_customer | other
    .addColumn("tags", "jsonb", (c) => c.notNull().defaultTo(sql`'[]'::jsonb`))
    .addColumn("intensity", "integer", (c) => c.notNull().defaultTo(1))
    .addColumn("why", "text")
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const t of ["voc_quotes", "organic_posts", "ads", "competitors", "run_log", "runs", "brands"]) {
    await db.schema.dropTable(t).ifExists().execute();
  }
}
