// TIME-02 of spec/table.md (section 21): the budgets hold only where they were calibrated, the runner label, Chromium
// major and Svelte minor of their decision record (RECORD), and only with that record's figures. A change to any of
// them turns this test red until a new record recalibrates the budgets (PRD-P2's recalibration).
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { BUDGETS, CALIBRATED, RECORD, SVELTE, TARGETS } from "./budgets.ts";

// The record's figures table: the budget column of each action's row
const ROW = { mount: "mount", swap: "page swap", select: "selection change" };

// @spec("TIME-02")
test.describe("TIME-02, the budgets are their record's and hold only where it measured them", () => {
  test("the budget job runs on the record's runner label, Chromium major and Svelte minor", ({
    browser,
  }) => {
    const ci = parse(readFileSync(".github/workflows/ci.yml", "utf8")) as {
      jobs: Record<string, { "runs-on"?: unknown } | undefined>;
    };
    expect(
      {
        runsOn: ci.jobs.budget?.["runs-on"],
        chromium: Number(browser.version().split(".")[0]),
        svelte: SVELTE.split(".").slice(0, 2).join("."),
      },
      "a new label, Chromium major or Svelte minor needs a recalibration record (PRD-P2)",
    ).toEqual(CALIBRATED);
  });
  test("the record names the label, versions and budgets budgets.ts holds", () => {
    const record = readFileSync(RECORD, "utf8");
    expect(record).toContain(`\`${CALIBRATED.runsOn}\``);
    expect(record).toMatch(new RegExp(`Chromium ${CALIBRATED.chromium}\\.\\d`));
    expect(record).toMatch(new RegExp(`Svelte ${CALIBRATED.svelte}\\.\\d`));
    for (const action of Object.keys(ROW) as (keyof typeof ROW)[])
      expect(record, `${RECORD}: the ${ROW[action]} row`).toMatch(
        new RegExp(
          `^ *\\| ${ROW[action]} +\\|.*\\| ${BUDGETS[action]} ms +\\| ${TARGETS[action]} ms +\\|$`,
          "m",
        ),
      );
  });
});
