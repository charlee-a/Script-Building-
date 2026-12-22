import { retryGoogleDoc } from "@app/core";

export const dynamic = "force-dynamic";

/** Create the run's Google Doc from its brief (after Google Docs has been connected). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let msg: string;
  try {
    const r = await retryGoogleDoc(id);
    msg = r.status === "ready" ? "Google Doc created." : `Google Doc ${r.status}: ${r.error}`;
  } catch (e: any) {
    msg = String(e?.message || e);
  }
  return new Response(null, { status: 303, headers: { Location: `/runs/${id}?msg=${encodeURIComponent(msg)}#delivery` } });
}
