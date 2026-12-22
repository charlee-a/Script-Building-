import { Kysely, sql } from "kysely";

// Stage 10 (delivery) and per-brand schedules.
// deliveries: what a finished run produced for the outside world: the client brief, a Google Doc, one video-production
// handoff package per approved script. brands.schedule: autopilot cadence for recurring runs.
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable("deliveries")
    .addColumn("id", "bigserial", (c) => c.primaryKey())
    .addColumn("created_at", "timestamptz", (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn("run_id", "text", (c) => c.notNull().references("runs.id").onDelete("cascade"))
    .addColumn("script_id", "bigint", (c) => c.references("scripts.id").onDelete("cascade"))
    .addColumn("kind", "text", (c) => c.notNull()) // brief | gdoc | handoff
    .addColumn("target", "text") // handoff: video style slug; gdoc: connection id
    .addColumn("status", "text", (c) => c.notNull().defaultTo("ready")) // ready | skipped | error
    .addColumn("url", "text")
    .addColumn("title", "text")
    .addColumn("body", "text") // markdown
    .addColumn("data", "jsonb", (c) => c.notNull().defaultTo(sql`'{}'::jsonb`))
    .execute();
  await db.schema.createIndex("deliveries_run_idx").on("deliveries").columns(["run_id", "kind"]).execute();
  // {cadence: off|weekly|biweekly|monthly, mode: autopilot|guided, product_url, lengths, last_run_at, last_run_id}
  await db.schema.alterTable("brands").addColumn("schedule", "jsonb").execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable("brands").dropColumn("schedule").execute();
  await db.schema.dropTable("deliveries").execute();
}
