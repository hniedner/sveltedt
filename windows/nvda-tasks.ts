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

// The task script of PRD-A5 with NVDA (docs/screen-reader-tasks.md). The table there holds every expected phrase; this
// file holds the keys. Each row is checked on the one announcement its last key produced.

// Every phrase NVDA speaks during an action, until 1 s of silence: "initial" would keep only the first speech message
test.use({ nvdaStartOptions: { capture: true } });

/** The ids this file drives, in the order of the table. */
const DRIVEN = ["N1", "N2", "N3", "N4", "N5", "N6", "N7", "N8", "N9", "N10"];

interface Task {
  phrases: string[];
  /** The row's mark, `not run: #N`, or null when the row is checked. */
  skip: string | null;
}

/** The task table by id. Throws on a row it cannot read, so a broken table never passes by checking nothing. */
function readTasks(): Map<string, Task> {
  const url = new URL("../docs/screen-reader-tasks.md", import.meta.url);
  const tasks = new Map<string, Task>();
  for (const line of readFileSync(url, "utf8").split("\n")) {
    // | Id | Page | Task | Keys | Phrases | Source | Mark |
    const cells = line.split("|").map((cell) => cell.trim());
    const id = cells[1] ?? "";
    if (!/^N\d+$/.test(id)) continue;
    if (cells.length !== 9) throw new Error(`${id}: not 7 cells`);
    const phrases = [...(cells[5] ?? "").matchAll(/`([^`]+)`/g)].map(
      (match) => match[1] ?? "",
    );
    const mark = cells[7] ?? "";
    if (!phrases.length) throw new Error(`${id}: no phrase`);
    if (mark && !/^not run: #\d+$/.test(mark))
      throw new Error(`${id}: the mark "${mark}" is not "not run: #N"`);
    tasks.set(id, { phrases, skip: mark || null });
  }
  const ids = [...tasks.keys()];
  if (ids.join() !== DRIVEN.join())
    throw new Error(
      `the table has ${ids.join()}, this file drives ${DRIVEN.join()}`,
    );
  return tasks;
}
const TASKS = readTasks();

/** A phrase on word boundaries: "row 1" does not match "row 10". */
const words = (phrase: string): RegExp =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`,
    "u",
  );

const ran: string[] = [];
const skipped: string[] = [];

/** Checks task `id` on `said`, the announcement of its last key; soft, so one run reports every missing phrase. */
function check(id: string, said: string): void {
  const task = TASKS.get(id);
  if (!task) throw new Error(`${id}: no row in the task table`);
  if (task.skip) {
    skipped.push(`${id} (${task.skip})`);
    return;
  }
  ran.push(id);
  for (const phrase of task.phrases)
    expect.soft(said, `${id}: "${phrase}"`).toMatch(words(phrase));
}

// What NVDA said in this test, one entry per action, with what ran: kept as a file of the job's artifact, because the
// run log expires. Written whether the test passed or not.
async function keepLog(
  nvda: NVDAPlaywright,
  browser: Browser,
  testInfo: TestInfo,
): Promise<void> {
  const record = {
    test: testInfo.title,
    project: testInfo.project.name,
    nvda: nvda.version,
    browser: browser.version(),
    windows: release(),
    image: `${process.env.ImageOS ?? "?"} ${process.env.ImageVersion ?? "?"}`,
    spoken: await nvda.spokenPhraseLog(),
  };
  console.log(JSON.stringify(record, undefined, 2));
  await writeFile(
    testInfo.outputPath("spoken.json"),
    JSON.stringify(record, undefined, 2),
  );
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

test.afterAll(() => {
  console.log(
    `Tasks checked: ${ran.join(", ") || "none"}. Skipped: ${skipped.join(", ") || "none"}.`,
  );
});

test("the table, its rows and a cell with its header", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  try {
    await open(page, nvda, "/table-plain.html");
    // T stops on the caption (decision 009), so Down enters the header row before the table commands
    await nvda.perform(NVDAKeyCodeCommands.moveToNextTable);
    check("N1", await nvda.lastSpokenPhrase());
    await nvda.next();
    check("N2", await nvda.lastSpokenPhrase());
    await nvda.perform(NVDAKeyCodeCommands.moveToNextRow);
    check("N3", await nvda.lastSpokenPhrase());
    await nvda.perform(NVDAKeyCodeCommands.moveToNextColumn);
    check("N4", await nvda.lastSpokenPhrase());
  } finally {
    await keepLog(nvda, browser, testInfo);
  }
});

test("a sort button, the row count after a sort and the new order", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  try {
    await open(page, nvda, "/sort-plain.html");
    await nvda.press("Tab");
    check("N5", await nvda.lastSpokenPhrase());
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
    check("N6", spokenPhrase);
    await nvda.perform(NVDAKeyCodeCommands.reportCurrentFocus);
    check("N7", await nvda.lastSpokenPhrase());
  } finally {
    await keepLog(nvda, browser, testInfo);
  }
});

test("the pager, a blocked step and the current page", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  try {
    await open(page, nvda, "/pager-plain.html");
    // The page's main landmark comes before the pager's navigation
    await nvda.nextLandmark();
    await nvda.nextLandmark();
    check("N8", await nvda.lastSpokenPhrase());
    // First page, then Previous page: both blocked on the first page and still focusable (PAGE-05)
    await nvda.press("Tab");
    await nvda.press("Tab");
    check("N9", await nvda.lastSpokenPhrase());
    await nvda.press("Tab");
    check("N10", await nvda.lastSpokenPhrase());
  } finally {
    await keepLog(nvda, browser, testInfo);
  }
});
