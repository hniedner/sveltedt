// TIME-02 of spec/table.md (section 21): the budgets hold only where they were calibrated, the runner label, Chromium
// major and Svelte minor of their decision record (docs/decisions/016-time-budgets.md). A change to any of them turns
// this test red until a new record recalibrates the budgets (PRD-P2's recalibration).
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { CALIBRATED } from "./budgets.ts";

const read = (...path: string[]): string => readFileSync(join(...path), "utf8");

// @spec("TIME-02")
test("TIME-02, the budget job runs on the runner label, Chromium major and Svelte minor its budgets were calibrated on", ({
  browser,
}) => {
  const ci = parse(read(".github", "workflows", "ci.yml")) as {
    jobs: { budget: { "runs-on": string } };
  };
  const svelte = (
    JSON.parse(read("node_modules", "svelte", "package.json")) as {
      version: string;
    }
  ).version;
  expect(
    {
      runsOn: ci.jobs.budget["runs-on"],
      chromium: Number(browser.version().split(".")[0]),
      svelte: svelte.split(".").slice(0, 2).join("."),
    },
    "a new label, Chromium major or Svelte minor needs a recalibration record (PRD-P2)",
  ).toEqual(CALIBRATED);
});
