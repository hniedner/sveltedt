// What the budget specs share on the test's side (TIME-01, LOCAL-47 to LOCAL-50):
// the time specs' run count and pause before a run, the median and the report each test writes. What runs in the page
// is each spec's own init script: Playwright serialises it into the page, so it can import nothing.
import type { Page, TestInfo } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const RUNS = 30;
// The reference page's rows, the table's first part and the parts after it (ROWS-02, ROWS-03)
export const ROWS = 1000;
export const FIRST = 100;
export const PART = 250;

// Waits until the table has drawn all its rows
export const allDrawn = (page: Page): Promise<unknown> =>
  page.waitForFunction(
    (rows) => document.querySelectorAll("tbody tr").length === rows,
    ROWS,
  );

// The same pause before every run: two frames and 100 ms, so the run does not start in the wake of the last one
export const idle = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        setTimeout(() => {
          reject(new Error("no frame within 30 s of the pause's start"));
        }, 30_000);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => setTimeout(resolve, 100)),
        );
      }),
  );

// The middle figure of an odd count; of an even count, the mean of the two middle figures
export const median = (figures: number[]): number => {
  const sorted = [...figures].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[half]
    : (sorted[half - 1] + sorted[half]) / 2;
};

// Writes a test's figures to reports/budget/<name>.json, which CI keeps, and attaches them to the test
export async function report(
  testInfo: TestInfo,
  name: string,
  result: object,
): Promise<void> {
  const body = `${JSON.stringify(result, null, 2)}\n`;
  mkdirSync(join("reports", "budget"), { recursive: true });
  writeFileSync(join("reports", "budget", `${name}.json`), body);
  await testInfo.attach(`${name}.json`, {
    body,
    contentType: "application/json",
  });
}
