import Link from "next/link";
import { getDb } from "@app/core";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const dynamic = "force-dynamic";

const lines = (xs: any) => (Array.isArray(xs) ? xs.join("\n") : "");
const selectCls = "h-9 rounded-md border border-input bg-background px-2 text-sm";

/** Agency brands: the profile every run of the brand writes within, and the autopilot schedule. */
export default async function BrandsPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const db = getDb();
  const brands: any[] = await db.selectFrom("brands").selectAll().orderBy("name").execute();
  const runs: any[] = await db.selectFrom("runs").select(["id", "brand_id", "status", "stage", "created_at", "product_url"]).orderBy("created_at", "desc").execute();
  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Brands</h1>
        <p className="text-sm text-muted-foreground">
          Each brand's profile is read by every run (diagnosis, concepts, scripts, QA and handoffs). A schedule makes the worker start a new run on its own;
          autopilot runs go straight through the three checkpoints and deliver. A brand appears here after its first run.
        </p>
      </div>
      {msg ? (
        <Alert>
          <AlertDescription>{msg}</AlertDescription>
        </Alert>
      ) : null}
      {brands.map((b) => {
        const p: any = b.profile || {};
        const sch: any = b.schedule || {};
        const last = runs.find((r) => r.brand_id === b.id);
        const n = runs.filter((r) => r.brand_id === b.id).length;
        return (
          <Card key={b.id} id={b.id} className="scroll-mt-20">
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                {b.name}
                <Badge variant="secondary">{b.domain}</Badge>
                {sch.cadence && sch.cadence !== "off" ? <Badge>{sch.cadence} · {sch.mode}</Badge> : null}
              </CardTitle>
              <CardDescription>
                {n} run(s){last ? <> · latest <Link className="underline" href={`/runs/${last.id}`}>{last.id}</Link> ({last.status} at {last.stage})</> : null}
                {sch.last_run_at ? ` · last scheduled run ${String(sch.last_run_at).slice(0, 10)}` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={`/api/brands/${b.id}`} method="post" className="grid gap-4 md:grid-cols-2">
                <label className="space-y-1 text-sm md:col-span-2">
                  <span className="font-medium">Voice</span>
                  <Textarea name="voice" defaultValue={p.voice || ""} placeholder="How the brand talks: tone, words it uses, who it sounds like" />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Claims we can't make (one per line)</span>
                  <Textarea name="cant_claim" defaultValue={lines(p.cant_claim)} />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Never say (one per line)</span>
                  <Textarea name="never_say" defaultValue={lines(p.never_say)} />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Past winners: angles, hooks, ads (one per line)</span>
                  <Textarea name="winners" defaultValue={lines(p.winners)} />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Past losers (one per line)</span>
                  <Textarea name="losers" defaultValue={lines(p.losers)} />
                </label>
                <label className="space-y-1 text-sm md:col-span-2">
                  <span className="font-medium">Notes for the team</span>
                  <Textarea name="notes" defaultValue={p.notes || ""} />
                </label>
                <div className="grid gap-3 rounded-md border p-3 md:col-span-2 md:grid-cols-4">
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Schedule</span>
                    <select name="cadence" defaultValue={sch.cadence || "off"} className={`${selectCls} w-full`}>
                      <option value="off">Off</option>
                      <option value="weekly">Weekly</option>
                      <option value="biweekly">Every 2 weeks</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Mode</span>
                    <select name="mode" defaultValue={sch.mode || "autopilot"} className={`${selectCls} w-full`}>
                      <option value="autopilot">Autopilot (no stops)</option>
                      <option value="guided">Guided (stops at 3 checkpoints)</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Product URL</span>
                    <Input name="product_url" defaultValue={sch.product_url || last?.product_url || ""} />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Lengths (s)</span>
                    <Input name="lengths" defaultValue={(sch.lengths || [30]).join(", ")} />
                  </label>
                </div>
                <div className="flex flex-wrap gap-3 md:col-span-2">
                  <Button type="submit">Save</Button>
                  <Button type="submit" name="run_now" value="1" variant="outline">Save and start a run now</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
