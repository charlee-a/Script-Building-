import { clientBrief, getDb } from "@app/core";

export const dynamic = "force-dynamic";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

/** Download a delivery as Markdown: a handoff package by id, or "brief" for the client brief. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; did: string }> }) {
  const { id, did } = await params;
  const db = getDb();
  let title: string, body: string;
  if (did === "brief") {
    const saved = await db.selectFrom("deliveries").select(["title", "body"]).where("run_id", "=", id).where("kind", "=", "brief").orderBy("id", "desc").executeTakeFirst();
    const b = saved?.body ? { title: saved.title || "brief", markdown: saved.body } : await clientBrief(id);
    title = b.title; body = b.markdown;
  } else {
    const row = await db.selectFrom("deliveries").select(["title", "body"]).where("run_id", "=", id).where("id", "=", Number(did)).executeTakeFirst();
    if (!row?.body) return new Response("Not found", { status: 404 });
    title = row.title || "handoff"; body = row.body;
  }
  return new Response(body, { headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="${slug(title)}.md"` } });
}
