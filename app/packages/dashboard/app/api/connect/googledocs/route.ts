import { googleDocsConnection, startGoogleDocsConnect } from "@app/core";

export const dynamic = "force-dynamic";

/** Connect the Graphed account's Google Docs (one-time Google sign-in), then come back to the run. */
export async function GET(req: Request) {
  const back = new URL(req.url).searchParams.get("run");
  const home = back ? `/runs/${back}` : "/brands";
  try {
    if (await googleDocsConnection()) return new Response(null, { status: 303, headers: { Location: `${home}?msg=${encodeURIComponent("Google Docs is already connected.")}` } });
    const url = await startGoogleDocsConnect();
    if (url) return new Response(null, { status: 303, headers: { Location: url } });
    return new Response(null, { status: 303, headers: { Location: `${home}?msg=${encodeURIComponent("Google Docs connected.")}` } });
  } catch (e: any) {
    return new Response(null, { status: 303, headers: { Location: `${home}?msg=${encodeURIComponent(`Could not start the Google sign-in: ${String(e?.message || e).slice(0, 200)}`)}` } });
  }
}
