// CLI for the whole pipeline (no worker needed). Runs until the next checkpoint (guided) or the end (autopilot).
//   npm run research -- --url https://loman.ai --brand "Loman AI" [--brief '{...}'] [--caps '{...}'] [--autopilot]
//   npm run research -- --run <id>                       continue a run (after an approval)
//   npm run research -- --run <id> --only teardown,diagnosis   redo just those stages
//   npm run research -- --run <id> --approve [--notes "..."] [--pick 2:30+60,5:30]   approve the checkpoint and continue
//   npm run research -- --run <id> --revise <scriptId> --note "..."   revise one script with a note
//   npm run research -- --run <id> --recheck               re-run the code checks on its scripts (no LLM)
//   npm run research -- --report <id>                    print the report
import { mkdirSync, writeFileSync } from "node:fs";
import { approve, createRun, destroyDb, recheckRun, reviseScript, runPipeline, runReport, scriptFiles } from "@app/core";

const arg = (k: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const flag = (k: string) => process.argv.includes(`--${k}`);

async function writeOut(id: string) {
  writeFileSync(`research-${id}.md`, await runReport(id));
  const files = await scriptFiles(id);
  if (files.length) {
    mkdirSync(`scripts-${id}`, { recursive: true });
    for (const f of files) writeFileSync(`scripts-${id}/${f.name}`, f.text);
  }
  console.log(`\nreport: packages/jobs/research-${id}.md${files.length ? ` · ${files.length} scripts in packages/jobs/scripts-${id}/` : ""}`);
}

async function main() {
  const report = arg("report");
  if (report) {
    console.log(await runReport(report));
    return;
  }
  let id = arg("run");
  if (!id) {
    const url = arg("url"), brand = arg("brand");
    if (!url || !brand) throw new Error("Pass --url and --brand, or --run <id>");
    id = await createRun({ brandName: brand, productUrl: url, brief: arg("brief") ? JSON.parse(arg("brief")!) : {}, caps: arg("caps") ? JSON.parse(arg("caps")!) : {}, mode: flag("autopilot") ? "autopilot" : "guided", by: "cli" });
    console.log(`run ${id}`);
  }
  if (flag("recheck")) {
    console.log(await recheckRun(id));
    await writeOut(id);
    return;
  }
  const reviseId = arg("revise");
  if (reviseId) {
    console.log(await reviseScript(id, Number(reviseId), arg("note") || "", { echo: true }));
    await writeOut(id);
    return;
  }
  if (flag("approve")) {
    const picks = arg("pick")?.split(",").map((p) => {
      const [n, l] = p.split(":");
      return { n: Number(n), lengths: l ? l.split("+").map(Number) : undefined };
    });
    console.log("approved:", await approve(id, { by: "cli", notes: arg("notes"), picks }));
  }
  const only = arg("only")?.split(",") as any;
  try {
    const r = await runPipeline(id, "cli", { echo: true, only });
    console.log(`\nrun ${id}: ${r.status} at ${r.stage}`);
  } finally {
    await writeOut(id);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => destroyDb());
