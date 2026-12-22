// Cron job: claims queued runs (lease) and runs their research stages. One run per invocation keeps jobs short;
// a crashed run's lease expires and the next tick resumes it from the first unfinished stage.
import { claimRun, destroyDb, runResearch } from "@app/core";

async function main() {
  const owner = `worker-${process.pid}-${Date.now().toString(36)}`;
  const id = await claimRun(owner);
  if (!id) {
    console.log("no queued runs");
    return;
  }
  console.log(`claimed run ${id}`);
  await runResearch(id, owner);
  console.log(`run ${id}: research done`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => destroyDb());
