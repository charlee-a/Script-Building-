import { Kysely, sql } from "kysely";

// Creative stages (5-9): ad and outlier teardowns (the cross-brand pattern library), the Schwartz diagnosis,
// scored concepts and versioned scripts with their QA.
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.alterTable("runs").addColumn("diagnosis", "jsonb").execute();
  await db.schema.alterTable("ads").addColumn("relevance", "integer").execute(); // 0 off-topic, 1 adjacent, 2 this product's job
  await db.schema.alterTable("ads").addColumn("lead_bucket", "text").execute(); // Schwartz §5.2 bucket A-E of the opening

  await db.schema
    .createTable("patterns")
    .addColumn("id", "bigserial", (c) => c.primaryKey())
    .addColumn("created_at", "timestamptz", (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn("run_id", "text", (c) => c.references("runs.id").onDelete("set null")) // the library outlives runs
    .addColumn("brand_id", "text")
    .addColumn("niche", "text", (c) => c.notNull())
    .addColumn("source_type", "text", (c) => c.notNull()) // ad | organic
    .addColumn("source_url", "text", (c) => c.notNull())
    .addColumn("advertiser", "text")
    .addColumn("days_running", "integer")
    .addColumn("outlier", "real")
    .addColumn("format", "text")
    .addColumn("length_s", "real")
    .addColumn("data", "jsonb", (c) => c.notNull()) // hook (spoken/visual/text), awareness, bucket, techniques, archetype, beats, cta, why
    .execute();
  await db.schema.createIndex("patterns_niche_idx").on("patterns").columns(["niche", "format"]).execute();

  await db.schema
    .createTable("concepts")
    .addColumn("id", "bigserial", (c) => c.primaryKey())
    .addColumn("run_id", "text", (c) => c.notNull().references("runs.id").onDelete("cascade"))
    .addColumn("n", "integer", (c) => c.notNull())
    .addColumn("data", "jsonb", (c) => c.notNull())
    .addColumn("judge", "jsonb")
    .addColumn("total", "real")
    .addColumn("chosen", "boolean", (c) => c.notNull().defaultTo(false))
    .addColumn("lengths", "jsonb") // lengths to script when chosen, e.g. [30, 60]
    .execute();

  await db.schema
    .createTable("scripts")
    .addColumn("id", "bigserial", (c) => c.primaryKey())
    .addColumn("created_at", "timestamptz", (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn("updated_at", "timestamptz", (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn("run_id", "text", (c) => c.notNull().references("runs.id").onDelete("cascade"))
    .addColumn("concept_id", "bigint", (c) => c.notNull().references("concepts.id").onDelete("cascade"))
    .addColumn("length_s", "integer", (c) => c.notNull())
    .addColumn("version", "integer", (c) => c.notNull().defaultTo(1))
    .addColumn("data", "jsonb", (c) => c.notNull()) // title, brief, beats, hooks, episodes, lyrics
    .addColumn("checks", "jsonb", (c) => c.notNull().defaultTo(sql`'[]'::jsonb`)) // deterministic findings
    .addColumn("qa", "jsonb") // three checklists, scored
    .addColumn("passed", "boolean")
    .addColumn("note", "text") // the user's revise note that produced this version
    .addColumn("history", "jsonb", (c) => c.notNull().defaultTo(sql`'[]'::jsonb`))
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable("scripts").execute();
  await db.schema.dropTable("concepts").execute();
  await db.schema.dropTable("patterns").execute();
  await db.schema.alterTable("ads").dropColumn("lead_bucket").execute();
  await db.schema.alterTable("ads").dropColumn("relevance").execute();
  await db.schema.alterTable("runs").dropColumn("diagnosis").execute();
}
