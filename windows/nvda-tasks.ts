import { NVDAKeyCodeCommands } from "@guidepup/guidepup";
import { nvdaTest as test, type NVDAPlaywright } from "@guidepup/playwright";
import {
  expect,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { release } from "node:os";
import { DRIVEN, readTasks, words } from "../scripts/screen-reader-tasks.ts";

// The task script of PRD-A5 with NVDA (docs/screen-reader-tasks.md). The table there holds every expected phrase,
// read by scripts/screen-reader-tasks.ts; this file holds the keys. Each row is checked on the one announcement its
// last key produced.

// Every phrase NVDA speaks during an action, until 1 s of silence: "initial" would keep only the first speech message
test.use({ nvdaStartOptions: { capture: true } });

const TASKS = readTasks(
  readFileSync(
    new URL("../docs/screen-reader-tasks.md", import.meta.url),
    "utf8",
  ),
);

/** One test's rows: every row it reached, in order, and those of them skipped by their mark. */
interface Rows {
  handled: string[];
  skipped: string[];
}

/** Checks row `id` on `said`, the announcement of its last key; soft, so one run reports every missing phrase. A row
 * marked not run is skipped, and the skip shows in the report. */
function check(rows: Rows, testInfo: TestInfo, id: string, said: string): void {
  const task = TASKS.get(id);
  if (!task) throw new Error(`${id}: no row in the task table`);
  rows.handled.push(id);
  if (task.skip) {
    rows.skipped.push(id);
    testInfo.annotations.push({
      type: "not run",
      description: `${id}: ${task.skip}`,
    });
    return;
  }
  for (const phrase of task.phrases)
    expect.soft(said, `${id}: "${phrase}"`).toMatch(words(phrase));
}

/** The end of a test that reached its last key: it handled exactly its rows, in order, so a dropped check fails. */
function handledAll(rows: Rows, ids: readonly string[]): void {
  expect(rows.handled, "every row of this test, in order").toEqual(ids);
}

// What NVDA said in this test, one entry per action, with the rows handled and skipped: kept as a file of the job's
// artifact, because the run log expires. Written whether the test passed or not; a failure to write it is reported
// beside the test's own error, never in its place.
async function keepLog(
  nvda: NVDAPlaywright,
  browser: Browser,
  testInfo: TestInfo,
  rows: Rows,
): Promise<void> {
  try {
    const record = {
      test: testInfo.title,
      project: testInfo.project.name,
      nvda: nvda.version,
      browser: browser.version(),
      windows: release(),
      image: `${process.env.ImageOS ?? "?"} ${process.env.ImageVersion ?? "?"}`,
      ...rows,
      spoken: await nvda.spokenPhraseLog(),
    };
    console.log(JSON.stringify(record, undefined, 2));
    await writeFile(
      testInfo.outputPath("spoken.json"),
      JSON.stringify(record, undefined, 2),
    );
  } catch (error) {
    console.error(`The phrase log of "${testInfo.title}" was not kept:`, error);
  }
}

// Guidepup finds the browser window by the page's title at the start of the window title NVDA reads, or by an
// application name it takes from Playwright's browserName, "chromium" for both channels. NVDA reads the site's
// "SvelteDT: ..." as "Svelte DT: ...", so with Chrome and Edge neither matched (decision 010). A one-word title that
// NVDA reads as written lets the title match work; no task's phrase reads it.
async function open(
  page: Page,
  nvda: NVDAPlaywright,
  path: string,
): Promise<void> {
  await page.goto(path);
  await page.locator("main").waitFor();
  await page.evaluate(() => {
    document.title = "Tasks";
  });
  await nvda.navigateToWebContent();
}

test("the table, its rows and a cell with its header", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [] };
  try {
    await open(page, nvda, "/table-plain.html");
    // T stops on the caption (decision 009), so Down enters the header row before the table commands
    await nvda.perform(NVDAKeyCodeCommands.moveToNextTable);
    check(rows, testInfo, "N1", await nvda.lastSpokenPhrase());
    await nvda.next();
    check(rows, testInfo, "N2", await nvda.lastSpokenPhrase());
    await nvda.perform(NVDAKeyCodeCommands.moveToNextRow);
    check(rows, testInfo, "N3", await nvda.lastSpokenPhrase());
    await nvda.perform(NVDAKeyCodeCommands.moveToNextColumn);
    check(rows, testInfo, "N4", await nvda.lastSpokenPhrase());
    handledAll(rows, DRIVEN.table);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

test("a sort button, the row count after a sort and the button's sort state", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [] };
  try {
    await open(page, nvda, "/sort-plain.html");
    await nvda.press("Tab");
    check(rows, testInfo, "N5", await nvda.lastSpokenPhrase());
    await nvda.press("Enter");
    // The press reached the button: the page records the consumer's onsort call (SORT-01)
    expect(
      await page.evaluate(
        () => (window as unknown as { __sorts: unknown[] }).__sorts,
      ),
    ).toEqual([[{ id: "code", direction: "asc" }]]);
    // The consumer's answer, as one that sets busy while it fetches: busy first, then the new order and rows. Two
    // calls with a render between them, or the count never leaves the live region. Speech outside an action is never
    // logged, so the answer comes inside one, which waits past Guidepup's 1 s silence cut-off.
    const { spokenPhrase } = await nvda.capture(async () => {
      await page.evaluate(() =>
        (
          window as unknown as { __table: { set(next: object): void } }
        ).__table.set({ busy: true }),
      );
      await expect(page.getByText("25 rows displayed")).toHaveCount(0);
      await page.evaluate(() =>
        (
          window as unknown as { __table: { set(next: object): void } }
        ).__table.set({
          sort: [{ id: "code", direction: "asc" }],
          busy: false,
        }),
      );
      await page.waitForTimeout(2000);
    });
    check(rows, testInfo, "N6", spokenPhrase);
    await nvda.perform(NVDAKeyCodeCommands.reportCurrentFocus);
    check(rows, testInfo, "N7", await nvda.lastSpokenPhrase());
    handledAll(rows, DRIVEN.sort);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

test("the pager, a blocked step and the current page", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [] };
  try {
    await open(page, nvda, "/pager-plain.html");
    // The page's main landmark comes before the pager's navigation
    await nvda.nextLandmark();
    await nvda.nextLandmark();
    check(rows, testInfo, "N8", await nvda.lastSpokenPhrase());
    // First page, then Previous page: both blocked on the first page and still focusable (PAGE-05)
    await nvda.press("Tab");
    await nvda.press("Tab");
    check(rows, testInfo, "N9", await nvda.lastSpokenPhrase());
    await nvda.press("Tab");
    check(rows, testInfo, "N10", await nvda.lastSpokenPhrase());
    handledAll(rows, DRIVEN.pager);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});
