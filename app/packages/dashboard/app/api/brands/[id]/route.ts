import { createRun, getDb } from "@app/core";

export const dynamic = "force-dynamic";

const lines = (v: FormDataEntryValue | null) => String(v || "").split("\n").map((x) => x.trim()).filter(Boolean);

/** Save a brand's profile and schedule; optionally start a run now with the schedule's settings. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await req.formData();
  const db = getDb();
  const brand: any = await db.selectFrom("brands").selectAll().where("id", "=", id).executeTakeFirst();
  if (!brand) return new Response("Not found", { status: 404 });
  const profile = {
    ...(brand.profile || {}),
    voice: String(f.get("voice") || "").trim(),
    cant_claim: lines(f.get("cant_claim")),
    never_say: lines(f.get("never_say")),
    winners: lines(f.get("winners")),
    losers: lines(f.get("losers")),
    notes: String(f.get("notes") || "").trim(),
  };
  const cadence = String(f.get("cadence") || "off");
  const productUrl = String(f.get("product_url") || "").trim();
  const lengths = String(f.get("lengths") || "").split(/[^0-9]+/).map(Number).filter((x) => x > 0);
  const schedule = { ...(brand.schedule || {}), cadence, mode: String(f.get("mode") || "autopilot"), product_url: productUrl, lengths: lengths.length ? lengths : [30] };
  let msg = "Saved.";
  try {
    if (cadence !== "off" && !/^https?:\/\//.test(productUrl)) throw new Error("A schedule needs the product URL.");
    let runId: string | null = null;
    if (f.get("run_now") && productUrl) {
      const prev = await db.selectFrom("runs").select("brief").where("brand_id", "=", id).orderBy("created_at", "desc").executeTakeFirst();
      runId = await createRun({ brandId: id, brandName: brand.name, productUrl, brief: (prev?.brief as any) || {}, mode: schedule.mode === "guided" ? "guided" : "autopilot", caps: { defaultLengths: schedule.lengths }, by: "dashboard" });
      if (cadence !== "off") Object.assign(schedule, { last_run_at: new Date().toISOString(), last_run_id: runId });
    }
    await db.updateTable("brands").set({ profile: JSON.stringify(profile), schedule: JSON.stringify(schedule), updated_at: new Date() }).where("id", "=", id).execute();
    if (runId) return new Response(null, { status: 303, headers: { Location: `/runs/${runId}?msg=${encodeURIComponent("Run queued. The worker starts it within 5 minutes.")}` } });
  } catch (e: any) {
    msg = String(e?.message || e);
  }
  return new Response(null, { status: 303, headers: { Location: `/brands?msg=${encodeURIComponent(msg)}#${id}` } });
}
