import { getDb, reviseScript } from "@app/core";

export const dynamic = "force-dynamic";

/** Revise one script with the user's note. It runs in the background (a few minutes); the page shows the new version when done. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  const note = String((await req.formData()).get("note") || "").trim();
  let msg = "Revising with your note. Refresh in about 3 minutes to see the new version.";
  if (!note) msg = "Write a note first.";
  else {
    void reviseScript(id, Number(sid), note).catch(async (e: any) => {
      console.error(e);
      await getDb()
        .insertInto("run_log")
        .values({ run_id: id, stage: "revise", level: "error", msg: `revise of script ${sid} failed: ${String(e?.message || e).slice(0, 500)}`, data: null })
        .execute()
        .catch(() => {});
    });
  }
  return new Response(null, { status: 303, headers: { Location: `/runs/${id}?msg=${encodeURIComponent(msg)}#script-${sid}` } });
}
