// Public surface of @app/core. Jobs and dashboard import from here (or from subpaths).
export { coreEnv, envSlice, loadLocalEnv, projectRoot } from "./config";
export { destroyDb, getDb } from "./db/index";
export type * from "./db/types";
export { createRun, claimRun, runResearch, upsertBrand, RESEARCH_STAGES } from "./pipeline";
export { researchReport } from "./research/report";
