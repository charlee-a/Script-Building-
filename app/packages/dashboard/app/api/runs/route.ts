import { createRun } from "@app/core";

export const dynamic = "force-dynamic";

const back = (path: string) => new Response(null, { status: 303, headers: { Location: path } });

/** New run from the home-page form. The worker job picks it up within 5 minutes. */
export async function POST(req: Request) {
  const f = await req.formData();
  const url = String(f.get("url") || "").trim();
  const brand = String(f.get("brand") || "").trim();
  if (!url || !brand) return back(`/?msg=${encodeURIComponent("Give a product URL and a brand name.")}`);
  const competitors = String(f.get("competitors") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const brief: Record<string, unknown> = { country: String(f.get("country") || "US").trim() || "US" };
  if (competitors.length) brief.competitors = competitors;
  for (const k of ["offer", "price", "target", "notes"]) {
    const v = String(f.get(k) || "").trim();
    if (v) brief[k] = v;
  }
  try {
    const id = await createRun({ brandName: brand, productUrl: url, brief, mode: f.get("autopilot") ? "autopilot" : "guided", by: "dashboard" });
    return back(`/runs/${id}?msg=${encodeURIComponent("Run queued. The worker starts it within 5 minutes.")}`);
  } catch (e: any) {
    return back(`/?msg=${encodeURIComponent(String(e?.message || e))}`);
  }
}
