// CLI: create a run and do the research stages inline (no worker needed). Prints the report at the end.
//   npm run research -- --url https://loman.ai --brand "Loman AI" [--brief '{"competitors":["Slang AI"]}'] [--caps '{"usdCap":5}']
//   npm run research -- --run <id> [--only ads,organic]     resume or redo stages of an existing run
//   npm run research -- --report <id>
import { writeFileSync } from "node:fs";
import { createRun, destroyDb, researchReport, runResearch } from "@app/core";

const arg = (k: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const report = arg("report");
  if (report) {
    console.log(await researchReport(report));
    return;
  }
  let id = arg("run");
  if (!id) {
    const url = arg("url"), brand = arg("brand");
    if (!url || !brand) throw new Error("Pass --url and --brand, or --run <id>");
    id = await createRun({ brandName: brand, productUrl: url, brief: arg("brief") ? JSON.parse(arg("brief")!) : {}, caps: arg("caps") ? JSON.parse(arg("caps")!) : {}, by: "cli" });
    console.log(`run ${id}`);
  }
  const only = arg("only")?.split(",") as any;
  try {
    await runResearch(id, "cli", { echo: true, only });
  } finally {
    const md = await researchReport(id);
    writeFileSync(`research-${id}.md`, md);
    console.log(`\nreport: packages/jobs/research-${id}.md`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => destroyDb());
