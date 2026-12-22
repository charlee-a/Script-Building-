import Link from "next/link";
import { notFound } from "next/navigation";
import { clientBrief, getDb, mdToHtml } from "@app/core";

export const dynamic = "force-dynamic";

/** The published client brief: the delivered version once the run has been delivered, otherwise a live preview. */
export default async function BriefPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  const run = await db.selectFrom("runs").select(["id", "status"]).where("id", "=", id).executeTakeFirst();
  if (!run) notFound();
  const saved = await db.selectFrom("deliveries").select(["body"]).where("run_id", "=", id).where("kind", "=", "brief").orderBy("id", "desc").executeTakeFirst();
  const md = saved?.body || (await clientBrief(id)).markdown;
  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <div className="no-print flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
        <Link href={`/runs/${id}`} className="hover:underline">← Back to the run</Link>
        <a href={`/api/runs/${id}/deliveries/brief`} className="hover:underline">Download .md</a>
        <span>{saved ? "Delivered version" : "Live preview (not delivered yet)"} · print this page to save a PDF</span>
      </div>
      <article className="brief" dangerouslySetInnerHTML={{ __html: mdToHtml(md) }} />
    </div>
  );
}
