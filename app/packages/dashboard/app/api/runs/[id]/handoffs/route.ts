import { rebuildHandoffs } from "@app/core";

export const dynamic = "force-dynamic";

/** Rebuild the run's production handoff packages (the brief and the Google Doc stay as they are). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let msg: string;
  try {
    const r = await rebuildHandoffs(id);
    msg = `Handoffs rebuilt: ${r.style} to a video style, ${r.live} to a live shoot, ${r.custom} custom.`;
  } catch (e: any) {
    msg = String(e?.message || e);
  }
  return new Response(null, { status: 303, headers: { Location: `/runs/${id}?msg=${encodeURIComponent(msg)}#delivery` } });
}
