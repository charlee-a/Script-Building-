import { approve } from "@app/core";

export const dynamic = "force-dynamic";

/** Approve the checkpoint a run is waiting at. At checkpoint 2 the form sends picks (concept numbers) and lengths. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await req.formData();
  const picks = f.getAll("pick").map((v) => {
    const n = Number(v);
    const lengths = String(f.get(`len_${n}`) || "").split(/[^0-9]+/).map(Number).filter((x) => x > 0);
    return { n, lengths: lengths.length ? lengths : undefined };
  });
  const notes = String(f.get("notes") || "").trim() || undefined;
  let msg: string;
  try {
    const r = await approve(id, { by: "dashboard", notes, picks: picks.length ? picks : undefined });
    msg = r.stage === "deliver" ? "Approved. The worker delivers within 5 minutes: the client brief, the Google Doc and the production handoffs." : "Approved. The worker continues the run within 5 minutes.";
  } catch (e: any) {
    msg = String(e?.message || e);
  }
  return new Response(null, { status: 303, headers: { Location: `/runs/${id}?msg=${encodeURIComponent(msg)}` } });
}
