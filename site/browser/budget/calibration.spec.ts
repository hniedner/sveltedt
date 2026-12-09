// TIME-02 of spec/table.md (section 21): the budgets hold only where they were calibrated, the runner label, Chromium
// major and Svelte minor of their decision records (RECORD for TIME-01's, LOCAL_RECORD for LOCAL-47's, MEMORY_RECORD
// for LOCAL-49's tolerance), and only with those records' figures. A change to any of them turns this test red until
// a new record recalibrates the budgets (PRD-P2's recalibration).
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import {
  BUDGETS,
  CALIBRATED,
  LOCAL_BUDGETS,
  LOCAL_RECORD,
  LOCAL_TARGETS,
  MEMORY_RECORD,
  MEMORY_TOLERANCE,
  RECORD,
  SVELTE,
  TARGETS,
} from "./budgets.ts";

// Each record's figures table: the label of each action's row, whose last two cells are its budget and target
interface Calibrated {
  statement: string;
  file: string;
  rows: Record<string, string>;
  budgets: Record<string, number>;
  targets: Record<string, number>;
}
const RECORDS: Calibrated[] = [
  {
    statement: "TIME-01",
    file: RECORD,
    rows: { mount: "mount", swap: "page swap", select: "selection change" },
    budgets: BUDGETS,
    targets: TARGETS,
  },
  {
    statement: "LOCAL-47",
    file: LOCAL_RECORD,
    rows: { page: "page change", sort: "new sort", filter: "new filter" },
    budgets: LOCAL_BUDGETS,
    targets: LOCAL_TARGETS,
  },
];

// A record names the runner label, Chromium major and Svelte minor of CALIBRATED
const expectCalibrated = (record: string): void => {
  expect(record).toContain(`\`${CALIBRATED.runsOn}\``);
  expect(record).toMatch(new RegExp(`Chromium ${CALIBRATED.chromium}\\.\\d`));
  expect(record).toMatch(new RegExp(`Svelte ${CALIBRATED.svelte}\\.\\d`));
};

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
  for (const { statement, file, rows, budgets, targets } of RECORDS)
    test(`${file} names the label, versions and ${statement}'s budgets budgets.ts holds`, () => {
      const record = readFileSync(file, "utf8");
      expectCalibrated(record);
      // Every action budgets.ts holds has its row
      expect(Object.keys(rows).sort(), `${file}: the rows`).toEqual(
        Object.keys(budgets).sort(),
      );
      for (const [action, label] of Object.entries(rows))
        expect(record, `${file}: the ${label} row`).toMatch(
          new RegExp(
            `^ *\\| ${label} +\\|.*\\| ${String(budgets[action])} ms +\\| ${String(targets[action])} ms +\\|$`,
            "m",
          ),
        );
    });
  test(`${MEMORY_RECORD} names the label, versions and tolerance budgets.ts holds`, () => {
    const record = readFileSync(MEMORY_RECORD, "utf8");
    expectCalibrated(record);
    const tolerance = MEMORY_TOLERANCE.toFixed(1);
    expect(record).toContain(
      `the tolerance, \`MEMORY_TOLERANCE\` in \`site/browser/budget/budgets.ts\`, is ${tolerance} bytes per row`,
    );
    // LOCAL-49: half of what one more kept list adds, so LOCAL-50's planted faults stay clearly outside it
    expect(MEMORY_TOLERANCE).toBeLessThanOrEqual(2);
  });
});
