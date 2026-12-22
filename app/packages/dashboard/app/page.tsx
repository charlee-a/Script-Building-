import Link from "next/link";
import { getDb } from "@app/core";
import { TriangleAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";

async function loadRuns() {
  try {
    return await getDb()
      .selectFrom("runs")
      .innerJoin("brands", "brands.id", "runs.brand_id")
      .select(["runs.id", "brands.name as brand", "runs.product_url", "runs.mode", "runs.status", "runs.stage", "runs.usage", "runs.created_at"])
      .orderBy("runs.created_at", "desc")
      .limit(50)
      .execute();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "database unreachable" };
  }
}

export default async function RunsPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const runs = await loadRuns();
  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Runs</h1>
        <p className="text-sm text-muted-foreground">Each run takes one product from research to scored concepts and checked scripts. Open a run to see its diagnosis, concepts and scripts.</p>
      </div>
      {msg ? (
        <Alert>
          <AlertDescription>{msg}</AlertDescription>
        </Alert>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>New run</CardTitle>
          <CardDescription>Research, diagnosis, concepts and scripts for one product. Guided runs stop at three checkpoints for your approval. The worker starts a queued run within 5 minutes.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action="/api/runs" method="post" className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium">Product URL</span>
              <Input name="url" type="url" required placeholder="https://loman.ai/" />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Brand name</span>
              <Input name="brand" required placeholder="Loman AI" />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Known competitors (comma-separated, optional)</span>
              <Input name="competitors" placeholder="Slang AI, Hostie, VoiceBit" />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Country</span>
              <Input name="country" defaultValue="US" />
            </label>
            <label className="space-y-1 text-sm md:col-span-2">
              <span className="font-medium">Brief notes (offer, price, target, angles tried; optional)</span>
              <Input name="notes" />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="autopilot" className="h-5 w-5" /> Autopilot (no checkpoints: picks the top concepts itself)
            </label>
            <div className="md:col-span-2">
              <Button type="submit">Start run</Button>
            </div>
          </form>
        </CardContent>
      </Card>
      {"error" in runs ? (
        <Alert variant="destructive">
          <TriangleAlert />
          <AlertTitle>Database unreachable</AlertTitle>
          <AlertDescription>{runs.error}</AlertDescription>
        </Alert>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Recent runs</CardTitle>
            <CardDescription>{runs.length} shown</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Run</TableHead>
                  <TableHead>Brand</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs"><Link href={`/runs/${r.id}`} className="underline">{r.id}</Link></TableCell>
                    <TableCell>{r.brand}</TableCell>
                    <TableCell className="max-w-64 truncate">{r.product_url}</TableCell>
                    <TableCell>
                      <Badge variant={r.status === "error" ? "destructive" : "secondary"}>{r.status}</Badge>
                    </TableCell>
                    <TableCell>{r.stage}</TableCell>
                    <TableCell className="text-right">${Number((r.usage as any)?.total_usd ?? 0).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
