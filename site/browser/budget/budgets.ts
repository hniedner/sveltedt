// PRD-P2's time figures in ms. The targets are the PRD's, confirmed by the owner (2026-12-08). The budgets are what
// TIME-01 asserts, fixed by RECORD from CI's first measured runs (the median x 1.5, rounded up to 50 ms for mount and
// page swap, to 10 ms for a selection change). They change only through a recalibration record (PRD-P2), which
// TIME-02 asks for when the budget job's runner label, Chromium major or Svelte minor moves from CALIBRATED, and which
// TIME-02 holds these figures to.
import { readFileSync } from "node:fs";

export const RECORD = "docs/decisions/016-time-budgets.md";
export const TARGETS = { mount: 500, swap: 200, select: 70 } as const;
export const BUDGETS: Record<keyof typeof TARGETS, number> = {
  mount: 100,
  swap: 200,
  select: 60,
};
// Where RECORD measured the budgets: the budget job's runs-on label, Chromium's major and Svelte's minor
export const CALIBRATED = {
  runsOn: "ubuntu-24.04",
  chromium: 159,
  svelte: "5.59",
};
// The installed Svelte, which the site is built with
export const SVELTE = (
  JSON.parse(readFileSync("node_modules/svelte/package.json", "utf8")) as {
    version: string;
  }
).version;

// PRD-P4's memory test (LOCAL-49 of spec/local.md): how far, in bytes per row, what the local source adds may sit from
// what its Int32Arrays hold. Below 4, so one more kept list of 4 bytes per row breaks it; until CI's calibration runs
// fix it, 1
export const MEMORY_TOLERANCE = 1;
