import { getDb } from "@app/core";
import { TriangleAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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

export default async function RunsPage() {
  const runs = await loadRuns();
  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Runs</h1>
        <p className="text-sm text-muted-foreground">Each run researches one product: intake, competitors, competitor ads, organic outliers, voice of customer.</p>
      </div>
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
                    <TableCell className="font-mono text-xs">{r.id}</TableCell>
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
