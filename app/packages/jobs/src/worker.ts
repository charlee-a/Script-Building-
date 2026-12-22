// Cron job: claims a queued run (lease) and runs its stages until the next checkpoint (guided) or the end (autopilot). One run per invocation keeps jobs short;
// a crashed run's lease expires and the next tick resumes it from the first unfinished stage.
import { claimRun, destroyDb, enqueueDueSchedules, runPipeline } from "@app/core";

async function main() {
  const scheduled = await enqueueDueSchedules();
  if (scheduled.length) console.log(`scheduled runs queued: ${scheduled.join(", ")}`);
  const owner = `worker-${process.pid}-${Date.now().toString(36)}`;
  const id = await claimRun(owner);
  if (!id) {
    console.log("no queued runs");
    return;
  }
  console.log(`claimed run ${id}`);
  const r = await runPipeline(id, owner);
  console.log(`run ${id}: ${r.status} at ${r.stage}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => destroyDb());
