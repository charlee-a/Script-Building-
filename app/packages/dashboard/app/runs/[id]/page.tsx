import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, googleDocsConnection, STYLES } from "@app/core";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

export const dynamic = "force-dynamic";

const CP_LABEL: Record<string, string> = {
  cp1: "Checkpoint 1: market diagnosis",
  cp2: "Checkpoint 2: pick the concepts to script",
  cp3: "Checkpoint 3: final review of the scripts",
};
const STAGES = ["intake", "competitors", "ads", "organic", "voc", "teardown", "diagnosis", "concepts", "scripts", "deliver"];

const isDown = (b: any) => /▼|below|down/i.test(String(b.tension || ""));
const isCrisis = (b: any) => /crisis/i.test(String(b.marker || ""));
const beatsOf = (d: any): any[] => (Array.isArray(d?.episodes) && d.episodes.length ? d.episodes.flatMap((e: any) => e.beats || []) : d?.beats || []);
const yes = (x: any) => x?.yes === true || x?.yes === "yes";

function failingItems(qa: any): string[] {
  return [
    ...(qa?.schwartz || []).filter((x: any) => !yes(x)).map((x: any) => `Schwartz ${x.n}: ${x.note || ""}`),
    ...(qa?.story || []).filter((x: any) => !yes(x)).map((x: any) => `Story ${x.n}: ${x.note || ""}`),
    ...(qa?.psychology || []).filter((x: any) => Number(x.score) < 2).map((x: any) => `Psychology ${x.n} (${x.score}/2): ${x.note || ""}`),
  ];
}

function ScoreBar({ label, s, need }: { label: string; s: any; need: string }) {
  if (!s) return null;
  const pct = Math.round((Number(s.score) / Math.max(1, Number(s.max))) * 100);
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold">
          {s.score}/{s.max} {s.pass ? "" : "· below pass"}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded bg-muted">
        <div className={`h-full ${s.pass ? "bg-primary" : "bg-destructive"}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-muted-foreground">{need}</p>
    </div>
  );
}

function Timeline({ beats }: { beats: any[] }) {
  const end = Math.max(1, ...beats.map((b) => Number(b.t1) || 0));
  return (
    <div className="space-y-1">
      <div className="flex h-10 gap-0.5">
        {beats.map((b, i) => (
          <div
            key={i}
            title={`${b.t0}-${b.t1}s ${b.marker || ""}`}
            className={`overflow-hidden rounded px-1 py-0.5 text-[11px] leading-tight ${isCrisis(b) ? "bg-destructive text-destructive-foreground" : isDown(b) ? "bg-muted text-muted-foreground" : "bg-primary/15"}`}
            style={{ flex: Math.max(0.5, Number(b.t1) - Number(b.t0)) }}
          >
            {b.marker}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>0s</span>
        <span>{end}s · shaded = above the line, grey = below, red = crisis</span>
      </div>
    </div>
  );
}

function BeatTable({ beats }: { beats: any[] }) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-28">Time</TableHead>
            <TableHead className="min-w-56">Spoken</TableHead>
            <TableHead className="min-w-40">On screen</TableHead>
            <TableHead className="min-w-56">Visual</TableHead>
            <TableHead className="min-w-40">Sound</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {beats.map((b, i) => (
            <TableRow key={i} className="align-top">
              <TableCell className="whitespace-nowrap">
                <div className="font-medium">
                  {b.t0}–{b.t1}s
                </div>
                <div className="text-xs text-muted-foreground">
                  {b.marker} {b.tension}
                </div>
              </TableCell>
              <TableCell className="whitespace-pre-line">{b.vo}</TableCell>
              <TableCell className="whitespace-pre-line text-sm">{b.on_screen}</TableCell>
              <TableCell className="text-sm">{b.visual}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{b.sfx_music}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ScriptCard({ runId, s, concept }: { runId: string; s: any; concept: any }) {
  const d = s.data || {};
  const q = s.qa?.score;
  const checks = ((s.checks as any[]) || []).filter((x) => x.level !== "info");
  const failing = failingItems(s.qa);
  const episodes: any[] = Array.isArray(d.episodes) ? d.episodes : [];
  return (
    <Card id={`script-${s.id}`} className="scroll-mt-20">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="text-xl">{d.title || concept.title}</CardTitle>
            <CardDescription>
              Concept {concept.n ?? ""} · {concept.format} · {s.length_s}s · {concept.audience} · {concept.matrix_cell} · version {s.version}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={s.passed ? "default" : "destructive"}>{s.passed ? "Passed all three checklists" : "Below the bar"}</Badge>
            <Button asChild variant="outline" size="sm">
              <a href={`/api/runs/${runId}/scripts/${s.id}`}>Download .txt</a>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {q ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <ScoreBar label="Schwartz" s={q.schwartz} need={`pass ≥26 + all critical${q.schwartz?.critical_failed?.length ? ` · failed ${q.schwartz.critical_failed.join(", ")}` : ""}`} />
            <ScoreBar label="Story" s={q.story} need={`pass ≥${q.story?.needed} + all ★${q.story?.star_failed?.length ? ` · failed ${q.story.star_failed.join(", ")}` : ""}`} />
            <ScoreBar label="Psychology" s={q.psychology} need={`pass ≥75% + all gates${q.psychology?.gates_failed?.length ? ` · failed ${q.psychology.gates_failed.join(", ")}` : ""}`} />
          </div>
        ) : null}
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <div className="text-xs text-muted-foreground">Desire</div>
            {concept.desire}
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Central claim</div>
            {concept.central_claim}
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Theme</div>
            {d.brief?.theme || concept.theme}
          </div>
        </div>
        <Timeline beats={beatsOf(d)} />
        {episodes.length ? (
          episodes.map((e) => (
            <div key={e.n} className="space-y-2">
              <h4 className="font-semibold">
                Episode {e.n}: {e.title}
              </h4>
              <BeatTable beats={e.beats || []} />
              {e.cliffhanger ? <p className="text-sm text-muted-foreground">Cliffhanger: {e.cliffhanger}</p> : null}
            </div>
          ))
        ) : (
          <BeatTable beats={d.beats || []} />
        )}
        {d.lyrics?.sections ? (
          <div className="space-y-2">
            <h4 className="font-semibold">Lyrics</h4>
            {d.lyrics.sections.map((x: any, i: number) => (
              <p key={i} className="whitespace-pre-line text-sm">
                <span className="font-medium">{x.name}</span>
                {"\n"}
                {(x.lines || []).join("\n")}
              </p>
            ))}
          </div>
        ) : null}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2">
            <h4 className="font-semibold">Alternative hooks</h4>
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              {(d.hooks || []).map((h: any, i: number) => (
                <li key={i}>
                  <span className="font-medium">“{h.spoken}”</span>
                  <div className="text-muted-foreground">
                    Visual: {h.visual} · On screen: {h.on_screen}
                  </div>
                </li>
              ))}
            </ol>
            {d.cta ? (
              <p className="text-sm">
                <span className="font-medium">CTA:</span> {d.cta}
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <h4 className="font-semibold">Before it runs</h4>
            <details className="text-sm">
              <summary className="cursor-pointer">Needs client data ({(d.needs_client_data || []).length})</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {(d.needs_client_data || []).map((x: string, i: number) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </details>
            <details className="text-sm">
              <summary className="cursor-pointer">Claims used ({(d.claims_used || []).length})</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {(d.claims_used || []).map((x: string, i: number) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </details>
            {d.production_notes ? (
              <details className="text-sm">
                <summary className="cursor-pointer">Production notes</summary>
                <p className="mt-2">{d.production_notes}</p>
              </details>
            ) : null}
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2">
            <h4 className="font-semibold">QA: top fixes</h4>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              {(s.qa?.top_fixes || []).map((x: string, i: number) => (
                <li key={i}>{x}</li>
              ))}
            </ol>
            {failing.length ? (
              <details className="text-sm">
                <summary className="cursor-pointer">Checklist items below full marks ({failing.length})</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {failing.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
          <div className="space-y-2">
            <h4 className="font-semibold">Checks in code</h4>
            {checks.length ? (
              <ul className="space-y-1 text-sm">
                {checks.map((x: any, i: number) => (
                  <li key={i} className={x.level === "error" ? "text-destructive" : ""}>
                    {x.level}: {x.text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No warnings.</p>
            )}
            <form action={`/api/runs/${runId}/scripts/${s.id}/revise`} method="post" className="space-y-2 pt-2">
              <label htmlFor={`note-${s.id}`} className="text-sm font-medium">
                Revise with a note
              </label>
              <Textarea id={`note-${s.id}`} name="note" placeholder="What should change? Your note overrides the method; everything else is kept." />
              <Button type="submit" size="sm">
                Revise this script
              </Button>
              {s.note ? <p className="text-xs text-muted-foreground">Last note: {s.note}</p> : null}
            </form>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function RunPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const { id } = await params;
  const { msg } = await searchParams;
  const db = getDb();
  const run: any = await db.selectFrom("runs").innerJoin("brands", "brands.id", "runs.brand_id").selectAll("runs").select("brands.name as brand").where("runs.id", "=", id).executeTakeFirst();
  if (!run) notFound();
  const [concepts, scripts, comps, quotes, outliers, log] = await Promise.all([
    db.selectFrom("concepts").selectAll().where("run_id", "=", id).orderBy("total", "desc").execute(),
    db.selectFrom("scripts").selectAll().where("run_id", "=", id).orderBy("id").execute(),
    db.selectFrom("competitors").selectAll().where("run_id", "=", id).orderBy("rank").execute(),
    db.selectFrom("voc_quotes").selectAll().where("run_id", "=", id).orderBy("intensity", "desc").orderBy("id").limit(15).execute(),
    db.selectFrom("organic_posts").selectAll().where("run_id", "=", id).where("kept", "=", true).orderBy("outlier", "desc").limit(6).execute(),
    db.selectFrom("run_log").select(["stage", "level", "msg", "at"]).where("run_id", "=", id).orderBy("id", "desc").limit(8).execute(),
  ]);
  const conceptById = new Map(concepts.map((c: any) => [Number(c.id), { ...(c.data as any), n: c.n }]));
  const d: any = run.dossier || {};
  const diag: any = run.diagnosis || null;
  const w: any = diag?.worksheet || {};
  const stages: any = run.stages || {};
  const usage: any = run.usage || {};
  const waiting = run.status === "checkpoint" ? String(run.stage) : null;
  const deliveries: any[] = await db.selectFrom("deliveries").select(["id", "kind", "target", "status", "url", "title", "script_id", "data"]).where("run_id", "=", id).orderBy("id").execute();
  const gdoc = deliveries.find((x) => x.kind === "gdoc");
  const handoffs = deliveries.filter((x) => x.kind === "handoff");
  const gconn = deliveries.length && gdoc?.status !== "ready" ? await googleDocsConnection() : null;

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="space-y-2">
        <Link href="/" className="text-sm text-muted-foreground hover:underline">
          ← All runs
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          {run.brand}: {d.product_name || run.product_url}
        </h1>
        <p className="text-sm text-muted-foreground">
          Run {run.id} · {run.mode} · <Badge variant={run.status === "error" ? "destructive" : "secondary"}>{run.status}</Badge> at {run.stage} · cost ${Number(usage.total_usd ?? 0).toFixed(2)}
        </p>
        <div className="flex flex-wrap gap-1">
          {STAGES.map((s) => (
            <span key={s} className={`rounded px-2 py-0.5 text-xs ${stages[s]?.status === "done" ? "bg-primary/15" : stages[s]?.status === "error" ? "bg-destructive text-destructive-foreground" : stages[s]?.status === "running" ? "bg-secondary" : "bg-muted text-muted-foreground"}`}>
              {s}
            </span>
          ))}
        </div>
        <nav className="flex flex-wrap gap-3 text-sm">
          <Link href={`/runs/${id}/brief`} className="font-medium underline">Client brief</Link>
          {deliveries.length ? <a href="#delivery">Delivery</a> : null}
          {scripts.length ? <a href="#scripts">Scripts ({scripts.length})</a> : null}
          {concepts.length ? <a href="#concepts">Concepts ({concepts.length})</a> : null}
          {diag ? <a href="#diagnosis">Diagnosis</a> : null}
          {d.product_name ? <a href="#research">Research</a> : null}
        </nav>
      </div>

      {msg ? (
        <Alert>
          <AlertDescription>{msg}</AlertDescription>
        </Alert>
      ) : null}
      {run.error ? (
        <Alert variant="destructive">
          <AlertDescription>{run.error}</AlertDescription>
        </Alert>
      ) : null}
      {["queued", "running"].includes(run.status) ? (
        <Card>
          <CardHeader>
            <CardTitle>Working</CardTitle>
            <CardDescription>The worker runs this in the background. Refresh to see progress.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {log.map((l: any, i: number) => (
                <li key={i} className={l.level === "error" ? "text-destructive" : ""}>
                  <span className="text-muted-foreground">{l.stage}</span> · {l.msg}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {waiting ? (
        <Card className="border-primary">
          <CardHeader>
            <CardTitle>{CP_LABEL[waiting] || waiting}</CardTitle>
            <CardDescription>
              {waiting === "cp1" && "Read the diagnosis below. Approve it, or approve with a note that steers the concepts."}
              {waiting === "cp2" && "Tick the concepts to script and set the lengths (seconds, comma-separated). Your note goes to the script writer."}
              {waiting === "cp3" && "Review the scripts below (revise any with a note first). Approving runs delivery: the client brief, the Google Doc and a production handoff for each script."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={`/api/runs/${id}/approve`} method="post" className="space-y-4">
              {waiting === "cp2" ? (
                <div className="space-y-2">
                  {concepts.map((c: any) => {
                    const x: any = c.data;
                    return (
                      <div key={c.id} className="flex flex-wrap items-center gap-3 text-sm">
                        <input type="checkbox" name="pick" value={c.n} id={`pick-${c.n}`} className="h-5 w-5" />
                        <label htmlFor={`pick-${c.n}`} className="min-w-0 flex-1">
                          <span className="font-medium">
                            #{c.n} {x.title}
                          </span>{" "}
                          · {x.format} · {c.total}/35
                        </label>
                        <Input name={`len_${c.n}`} defaultValue={(x.recommended_lengths || []).slice(0, 1).join(",")} className="w-24" aria-label={`Lengths for concept ${c.n}`} />
                      </div>
                    );
                  })}
                </div>
              ) : null}
              <Textarea name="notes" placeholder="Optional note (e.g. apply the judge's fix to each)" />
              <Button type="submit">{waiting === "cp3" ? "Approve and deliver" : waiting === "cp2" ? "Script the ticked concepts" : "Approve diagnosis"}</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {deliveries.length ? (
        <section id="delivery" className="scroll-mt-20 space-y-4">
          <h2 className="text-xl font-semibold">Delivery</h2>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Client brief</CardTitle>
              <CardDescription>The research, diagnosis, concepts and scripts in one document for the client.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3 text-sm">
              <Button asChild size="sm"><Link href={`/runs/${id}/brief`}>Open the brief</Link></Button>
              <Button asChild size="sm" variant="outline"><a href={`/api/runs/${id}/deliveries/brief`}>Download .md</a></Button>
              {gdoc?.status === "ready" && gdoc.url ? (
                <Button asChild size="sm" variant="outline"><a href={gdoc.url} target="_blank" rel="noreferrer">Open the Google Doc</a></Button>
              ) : gconn ? (
                <form action={`/api/runs/${id}/gdoc`} method="post"><Button type="submit" size="sm" variant="outline">Create Google Doc</Button></form>
              ) : (
                <Button asChild size="sm" variant="outline"><a href={`/api/connect/googledocs?run=${id}`}>Connect Google Docs</a></Button>
              )}
              {gdoc && gdoc.status !== "ready" ? <span className="text-muted-foreground">{(gdoc.data as any)?.error}</span> : null}
              <form action={`/api/runs/${id}/handoffs`} method="post"><Button type="submit" size="sm" variant="ghost">Rebuild handoffs</Button></form>
            </CardContent>
          </Card>
          {handoffs.map((h) => {
            const style = STYLES.find((x: any) => x.slug === h.target);
            const cmd = (h.data as any)?.command;
            return (
              <Card key={h.id}>
                <CardHeader>
                  <CardTitle className="text-base">{h.title}</CardTitle>
                  <CardDescription>{style ? `${style.name}. ${(h.data as any)?.fit || ""}` : h.target === "live-shoot" ? "Live shoot: this concept needs the real product on camera, so it is never handed to a generated style. The package is a crew brief with a shot list." : "No locked video style fits this format: the package is a general production brief."}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {cmd ? (
                    <>
                      <p className="text-muted-foreground">Paste in Claude Code (Graphed CLI signed in), followed by the downloaded package:</p>
                      <pre className="whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">{cmd}</pre>
                    </>
                  ) : null}
                  <div className="flex flex-wrap gap-3">
                    <Button asChild size="sm" variant="outline"><a href={`/api/runs/${id}/deliveries/${h.id}`}>Download handoff package (.md)</a></Button>
                    {h.script_id ? <Button asChild size="sm" variant="ghost"><a href={`/api/runs/${id}/scripts/${h.script_id}`}>Script .txt</a></Button> : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </section>
      ) : null}

      {scripts.length ? (
        <section id="scripts" className="scroll-mt-20 space-y-4">
          <h2 className="text-xl font-semibold">Scripts</h2>
          {scripts.map((s: any) => (
            <ScriptCard key={s.id} runId={id} s={s} concept={conceptById.get(Number(s.concept_id)) || {}} />
          ))}
        </section>
      ) : null}

      {concepts.length ? (
        <section id="concepts" className="scroll-mt-20 space-y-4">
          <h2 className="text-xl font-semibold">Concepts</h2>
          <Card>
            <CardContent className="space-y-4 pt-6">
              {concepts.map((c: any) => {
                const x: any = c.data;
                const j: any = c.judge || {};
                return (
                  <details key={c.id} className="rounded border p-3">
                    <summary className="cursor-pointer">
                      <span className="font-medium">
                        #{c.n} {x.title}
                      </span>{" "}
                      · {x.format} · {x.audience} · {x.matrix_cell} · <span className="font-semibold">{c.total}/35</span>
                      {c.chosen ? <Badge className="ml-2">chosen: {(c.lengths || []).join(", ")}s</Badge> : null}
                    </summary>
                    <div className="mt-3 space-y-2 text-sm">
                      <p>
                        <span className="font-medium">Angle:</span> {x.angle}
                      </p>
                      <p>
                        <span className="font-medium">Story:</span> {x.story}
                      </p>
                      <p className="text-muted-foreground">
                        Crisis: {x.crisis} · Climax: {x.climax} · Theme: {x.theme}
                      </p>
                      <ul className="list-disc pl-5">
                        {(x.hooks || []).map((h: any, i: number) => (
                          <li key={i}>“{h.spoken}” · {h.on_screen}</li>
                        ))}
                      </ul>
                      <p>
                        <span className="font-medium">Judge:</span> {j.weakness} <span className="font-medium">Fix:</span> {j.fix}
                      </p>
                    </div>
                  </details>
                );
              })}
            </CardContent>
          </Card>
        </section>
      ) : null}

      {diag ? (
        <section id="diagnosis" className="scroll-mt-20 space-y-4">
          <h2 className="text-xl font-semibold">Diagnosis</h2>
          <Card>
            <CardContent className="space-y-4 pt-6 text-sm">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <div className="text-xs text-muted-foreground">Dominant desire</div>
                  <div className="font-medium">{w.dominant_desire?.desire}</div>
                  <div className="text-muted-foreground">{w.dominant_desire?.why}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Sophistication</div>
                  <div className="font-medium">{w.sophistication?.stage}</div>
                  <div className="text-muted-foreground">{w.sophistication?.why}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Central claim</div>
                  {w.central_claim}
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Mechanism</div>
                  <span className="font-medium">{w.mechanism?.name}</span>: {w.mechanism?.description}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Awareness by audience</div>
                <ul className="list-disc pl-5">
                  {(w.audiences || []).map((a: any, i: number) => (
                    <li key={i}>
                      {a.audience}: <span className="font-medium">{a.awareness}</span> · {a.why}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Research summary</div>
                <ul className="list-disc pl-5">
                  {(diag.research_summary || []).map((p: any, i: number) => (
                    <li key={i}>{p.point}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Objections</div>
                <ul className="list-disc pl-5">
                  {(w.objections || []).map((o: any, i: number) => (
                    <li key={i}>
                      <span className="font-medium">{o.objection}</span> → {o.answer}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Opening candidates</div>
                <ul className="list-disc pl-5">
                  {(w.opening_candidates || []).map((o: any, i: number) => (
                    <li key={i}>“{o.line}”</li>
                  ))}
                </ul>
              </div>
              {(diag.needs_client_data || []).length ? (
                <div>
                  <div className="text-xs text-muted-foreground">Needs client data</div>
                  <ul className="list-disc pl-5">
                    {diag.needs_client_data.map((x: string, i: number) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </section>
      ) : null}

      {d.product_name ? (
        <section id="research" className="scroll-mt-20 space-y-4">
          <h2 className="text-xl font-semibold">Research</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Competitors</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {comps.map((c: any) => (
                    <li key={c.id}>
                      <span className="font-medium">{c.name}</span> · {c.kind}
                      {c.selected ? " · mined" : ""} {c.meta_page_name ? `· Meta: ${c.meta_page_name}` : ""}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Organic outliers</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {outliers.map((p: any) => (
                    <li key={p.id}>
                      <a href={p.url} className="underline" target="_blank" rel="noreferrer">
                        {p.platform} @{p.creator}
                      </a>{" "}
                      · {p.outlier}× median · {String(p.caption || "").slice(0, 90)}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Voice of customer (verbatim, top 15)</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm">
                {quotes.map((q: any) => (
                  <li key={q.id}>
                    “{q.quote}”{" "}
                    <a href={q.source_url} className="text-muted-foreground underline" target="_blank" rel="noreferrer">
                      {q.source_type}
                    </a>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
