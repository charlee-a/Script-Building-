import { getDb, scriptText } from "@app/core";

export const dynamic = "force-dynamic";

/** One script as a .txt download. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  const db = getDb();
  const s = await db.selectFrom("scripts").selectAll().where("run_id", "=", id).where("id", "=", Number(sid)).executeTakeFirst();
  if (!s) return new Response("Script not found", { status: 404 });
  const c = await db.selectFrom("concepts").selectAll().where("id", "=", s.concept_id).executeTakeFirst();
  const run = await db.selectFrom("runs").innerJoin("brands", "brands.id", "runs.brand_id").select("brands.name as brand").where("runs.id", "=", id).executeTakeFirst();
  const concept: any = c?.data || {};
  const text = scriptText(s as any, concept, run?.brand || "");
  const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const name = `${slug(run?.brand || "brand")}-${slug(concept.title || "script")}-${s.length_s}s-v${s.version}.txt`;
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": `attachment; filename="${name}"` } });
}
