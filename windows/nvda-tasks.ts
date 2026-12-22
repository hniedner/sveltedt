import { NVDAKeyCodeCommands, type CommandOptions } from "@guidepup/guidepup";
import { nvdaTest as test, type NVDAPlaywright } from "@guidepup/playwright";
import {
  expect,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { release } from "node:os";
import { fileURLToPath } from "node:url";
import {
  DRIVEN,
  oneAnnouncement,
  readTasks,
  words,
} from "../scripts/screen-reader-tasks.ts";
import { nextSpoken } from "../scripts/nvda-repress.ts";

// The task script of PRD-A5 with NVDA (docs/screen-reader-tasks.md). The table there holds every expected phrase,
// read by scripts/screen-reader-tasks.ts; this file holds the keys. Each row is checked on the one announcement its
// last key produced.

// Every phrase NVDA speaks during an action, until 1 s of silence after a phrase: "initial" would keep only the first
// speech message. The first phrase may take up to 15 s, as NVDA's core freezes for seconds in Firefox (at most 9.5 s
// measured, #730). A constant, as the fixture's own type names no captureOptions, which it hands on to nvda.start
const SPEECH = {
  capture: true,
  captureOptions: { initialTimeout: 15_000 },
} satisfies CommandOptions;
test.use({ nvdaStartOptions: SPEECH });

const TASKS = readTasks(
  readFileSync(
    new URL("../docs/screen-reader-tasks.md", import.meta.url),
    "utf8",
  ),
);

/** One test's rows: every row it reached, in order, and those of them skipped, each with its mark; and the window
 * in front at each point the test looked. */
interface Rows {
  handled: string[];
  skipped: string[];
  /** The steps whose key NVDA never answered and that were pressed once more (#730); kept in the phrase log */
  repressed?: string[];
  front: Record<string, Front>;
}

/** The window in front, as Windows reports it, the modifier keys it holds down, and what was done to put the page in
 * front, if that was asked (windows/foreground.ps1); `ms`, how long the reading took. */
interface Front {
  title: string;
  class: string;
  process: string | null;
  down: string[];
  repaired?: string[];
  ms: number;
}

// The process of each project's browser, as Windows names it
const PROCESS: Record<string, string> = {
  firefox: "firefox",
  chrome: "chrome",
  msedge: "msedge",
};

// The title open() gives the page; the browser's window title starts with it
const TITLE = "Tasks";

/** Reads the window in front; with `testInfo`, first puts the test's page in front if it is not. */
function front(testInfo?: TestInfo): Front {
  const raise = testInfo
    ? ["-Process", PROCESS[testInfo.project.name], "-Title", TITLE]
    : [];
  const started = Date.now();
  const output = execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      fileURLToPath(new URL("foreground.ps1", import.meta.url)),
      ...raise,
    ],
    // Hidden: a console window of its own would itself take the front. A first reading on a fresh runner took over
    // 30 s once (#727: a slow compile of the script's C# or a blocked raise, not known; `ms` will tell)
    { encoding: "utf8", timeout: 120_000, windowsHide: true },
  );
  try {
    return {
      ...(JSON.parse(output) as Omit<Front, "ms">),
      ms: Date.now() - started,
    };
  } catch (error) {
    throw new Error(`foreground.ps1 printed no JSON: ${output.slice(0, 200)}`, {
      cause: error,
    });
  }
}

/** Whether the test's keys reach its page: the page is the window in front and no modifier key is held. */
function inFront(seen: Front, testInfo: TestInfo): boolean {
  return (
    seen.process === PROCESS[testInfo.project.name] &&
    seen.title.startsWith(TITLE) &&
    seen.down.length === 0
  );
}

/** Records `seen` at `point`; throws when the test's keys would not reach its page, so the test fails as "Could not
 * check" (beside any row it already heard wrong, if the page was lost after the focus step). `cause` is the error
 * that led here, if one did. */
function requireFront(
  rows: Rows,
  point: string,
  testInfo: TestInfo,
  seen: Front,
  cause?: unknown,
): void {
  rows.front[point] = seen;
  if (!inFront(seen, testInfo))
    throw new Error(
      `Could not check: the page is not the window in front, or a modifier key is held, ${point} (${JSON.stringify(seen)})`,
      { cause },
    );
}

/** The window in front, read twice when Windows names none: it does for a moment while windows change. */
async function settled(): Promise<Front> {
  const seen = front();
  if (seen.process !== null) return seen;
  await new Promise((resolve) => setTimeout(resolve, 500));
  return front();
}

// The first reading compiles foreground.ps1's C#, once for the run: done here, so no test's time includes it
test.beforeAll(() => {
  console.log(`The first reading of the window in front took ${front().ms} ms`);
});

/** Checks row `id` on `said`, the announcement of its last key; soft, so one run reports every missing phrase. A row
 * marked not run, in every browser or in this test's, is skipped, and its mark shows in the phrase log (the list
 * reporter prints no annotation). Returns whether the row was checked, so a test's own check of what the reader said
 * runs only then. */
function check(rows: Rows, id: string, said: string): boolean {
  const task = TASKS.get(id);
  if (!task) throw new Error(`${id}: no row in the task table`);
  rows.handled.push(id);
  if (
    task.skip &&
    (task.browser === null || task.browser === test.info().project.name)
  ) {
    rows.skipped.push(`${id}: ${task.skip}`);
    return false;
  }
  // "" after the capture's wait: NVDA spoke nothing for 15 s after the key, its core busy or the key lost.
  // Each such key costs 15 s, and the pager's keys are pressed once more when silent: its eight keys all silent twice
  // would add 4 min to the test, which the 5 min test timeout then ends; a run like that fails anyway
  const silent =
    said === "" ? " (NVDA spoke nothing within 15 s of the key, #730)" : "";
  for (const phrase of task.phrases)
    expect.soft(said, `${id}: "${phrase}"${silent}`).toMatch(words(phrase));
  return true;
}

/** The end of a test that reached its last key: it handled exactly its rows, in order, so a dropped check fails. */
function handledAll(rows: Rows, ids: readonly string[]): void {
  expect(rows.handled, "every row of this test, in order").toEqual(ids);
}

// What NVDA said in this test, one entry per action, with the rows handled and skipped: kept as a file of the job's
// artifact, because the run log expires. Written whether the test passed or not; a failure to write it fails the test
// softly, beside the test's own error, never in its place.
async function keepLog(
  nvda: NVDAPlaywright,
  browser: Browser,
  testInfo: TestInfo,
  rows: Rows,
): Promise<void> {
  try {
    rows.front["at the end"] = front();
  } catch (error) {
    console.error(
      `The window in front at the end of "${testInfo.title}" was not read:`,
      error,
    );
    expect.soft(error, "the window in front was read").toBeUndefined();
  }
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
    expect.soft(error, "the phrase log was kept").toBeUndefined();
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
  rows: Rows,
  testInfo: TestInfo,
): Promise<void> {
  await page.goto(path);
  await page.locator("main").waitFor();
  await page.evaluate((title) => {
    document.title = title;
  }, TITLE);
  // Another window can hold the front, or a modifier key be left down, between tests (#727): both are undone first,
  // and every repair is shown in the report, so a repair that recurs is seen
  const repaired = front(testInfo);
  for (const description of repaired.repaired ?? []) {
    testInfo.annotations.push({ type: "repaired", description });
    console.warn(`${testInfo.title}: ${description}`);
  }
  requireFront(rows, "before the focus step", testInfo, repaired);
  try {
    await nvda.navigateToWebContent();
  } catch (error) {
    let seen: Front;
    try {
      seen = await settled();
    } catch (probe) {
      console.error("The window in front could not be read:", probe);
      throw error;
    }
    requireFront(rows, "when the focus step failed", testInfo, seen, error);
    throw error;
  }
  requireFront(rows, "after the focus step", testInfo, await settled());
  // The focus step ends with a captured Ctrl+Home. A freeze in NVDA can hold the step's earlier keys until after it,
  // and the late Tab's focus then moves the reading cursor into the page (#738): its phrase joins Ctrl+Home's in the
  // capture. Ctrl+Home is pressed once more, shown as a repair, as it is when NVDA spoke nothing in the capture's 15 s;
  // a second miss fails the test. A late phrase after the capture's 1 s of silence is not caught here (none in 270
  // focus steps of the #730 runs); it joins the test's first capture, and that row fails if the late focus moved the
  // reading cursor.
  // What a capture that is not one announcement heard: nothing within the first-phrase wait, or more phrases
  const heard = (said: string): string =>
    said === "" ? "nothing within 15 s" : `"${said}"`;
  const first = await nvda.lastSpokenPhrase();
  if (oneAnnouncement(first)) return;
  const description = `the focus step's Ctrl+Home heard ${heard(first)}: Ctrl+Home again`;
  testInfo.annotations.push({ type: "repaired", description });
  console.warn(`${testInfo.title}: ${description}`);
  await nvda.press("Control+Home");
  const again = await nvda.lastSpokenPhrase();
  if (!oneAnnouncement(again))
    throw new Error(
      `Could not check: the focus step's Ctrl+Home heard ${heard(first)}, and Ctrl+Home again heard ${heard(again)}`,
    );
}

/** Passes the consumer's next props to the page (window.__table, as the sort and slow pages take them). */
const setTable = (page: Page, next: object) =>
  page.evaluate(
    (props) =>
      (
        window as unknown as { __table: { set(next: object): void } }
      ).__table.set(props),
    next,
  );

/** The onsort calls the sort page recorded (window.__sorts). */
const sorts = (page: Page) =>
  page.evaluate(() => (window as unknown as { __sorts: unknown[] }).__sorts);

// @spec("A11Y-50")
test("the table, its rows and a cell with its header", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [], front: {} };
  try {
    await open(page, nvda, "/table-plain.html", rows, testInfo);
    // T stops on the caption (decision 009), so Down enters the header row before the table commands
    await nvda.perform(NVDAKeyCodeCommands.moveToNextTable);
    check(rows, "N1", await nvda.lastSpokenPhrase());
    await nvda.next();
    check(rows, "N2", await nvda.lastSpokenPhrase());
    await nvda.perform(NVDAKeyCodeCommands.moveToNextRow);
    check(rows, "N3", await nvda.lastSpokenPhrase());
    await nvda.perform(NVDAKeyCodeCommands.moveToNextColumn);
    check(rows, "N4", await nvda.lastSpokenPhrase());
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.table);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

// @spec("A11Y-50")
test("a sort button, the row count after a sort and the button's sort state", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [], front: {} };
  try {
    await open(page, nvda, "/sort-plain.html", rows, testInfo);
    // Past the table's skip link (A11Y-36) to the first sort button
    await nvda.press("Tab");
    await nvda.press("Tab");
    check(rows, "N5", await nvda.lastSpokenPhrase());
    // No row reads the press's speech, so it is not captured: a capture that heard nothing would wait 15 s
    await nvda.press("Enter", { capture: false });
    // The press reached the button: the page records the consumer's onsort call (SORT-01). Uncaptured, the press
    // returns once the key is sent, before NVDA has handled it, so the page is polled, as long as a capture waits
    await expect
      .poll(() => sorts(page), { timeout: 15_000 })
      .toEqual([[{ id: "code", direction: "asc" }]]);
    // The consumer's answer, as one that sets busy while it fetches: busy first, then the new order and rows. Two
    // calls with a render between them, or the count never leaves the live region. Speech outside an action is never
    // logged, so the answer comes inside one, which waits past Guidepup's 1 s silence cut-off (the answer is spoken
    // during the action, so the 15 s wait for a first phrase does not apply).
    const { spokenPhrase } = await nvda.capture(async () => {
      await setTable(page, { busy: true });
      await expect(page.getByText("25 rows displayed")).toHaveCount(0);
      await setTable(page, {
        sort: [{ id: "code", direction: "asc" }],
        busy: false,
      });
      await page.waitForTimeout(2000);
    });
    check(rows, "N6", spokenPhrase);
    await nvda.perform(NVDAKeyCodeCommands.reportCurrentFocus);
    check(rows, "N7", await nvda.lastSpokenPhrase());
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.sort);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

// @spec("A11Y-50")
test("the pager, a blocked step and the current page", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const repressed: string[] = [];
  const rows: Rows = { handled: [], skipped: [], repressed, front: {} };
  try {
    await open(page, nvda, "/pager-plain.html", rows, testInfo);
    // The reader starts in main, at the page's heading, so the first D reaches the pager's navigation (first run)
    await nvda.nextLandmark();
    check(rows, "N8", await nvda.lastSpokenPhrase());
    // First page, then Previous page: both blocked on the first page and still focusable (PAGE-05)
    await nvda.press("Tab");
    await nvda.press("Tab");
    check(rows, "N9", await nvda.lastSpokenPhrase());
    // Browse mode reads on from the focused button, across the whitespace before the page numbers (#543)
    await nextSpoken(nvda, repressed, "N10");
    check(rows, "N10", await nvda.lastSpokenPhrase());
    // Seven items to the last button: a stop between any two of them would leave the seventh key short (#543)
    for (let i = 0; i < 7; i++)
      await nextSpoken(nvda, repressed, `N11 key ${i + 1}`);
    check(rows, "N11", await nvda.lastSpokenPhrase());
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.pager);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

// @spec("A11Y-50")
test("a filter: its button, its dialog, an option and its badge", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [], front: {} };
  try {
    // ?answer: the page applies each onfilters record at once, as an application does, so the badge shows
    await open(page, nvda, "/filter-dialog.html?answer", rows, testInfo);
    // Past the table's skip link (A11Y-36) to the first filter button
    await nvda.press("Tab");
    await nvda.press("Tab");
    check(rows, "N12", await nvda.lastSpokenPhrase());
    await nvda.press("Enter");
    check(rows, "N13", await nvda.lastSpokenPhrase());
    // The field put NVDA in focus mode; the first Escape only leaves it, says nothing and never reaches the page
    // (measured in all three browsers, #638), so it is not captured: a capture that heard nothing would wait 15 s. Were
    // a later NVDA to pass that key to the page, the dialog would close on it and N14 would fail as a silent key
    await nvda.press("Escape", { capture: false });
    await nvda.press("Escape");
    const closed = await nvda.lastSpokenPhrase();
    check(rows, "N14", closed);
    // NVDA with Firefox first echoes the state the button had ("Name, button, expanded, Filter Name") and then settles
    // on the real one after the last ". ": the settled part must not say "expanded" (#753). The row is not run in
    // Firefox, where even the settled part may still say "expanded" (1 of 5 runs): Firefox may report the focus before
    // the state change that came with it (#1714, Mozilla bug 2107606). A later focus on the button is current there:
    // N18's and N19's keys check it
    if (check(rows, "N15", closed))
      expect
        .soft(
          closed.split(". ").at(-1),
          'N15: the settled phrase is not "expanded"',
        )
        .not.toMatch(words("expanded"));
    await nvda.press("Tab");
    await nvda.press("Enter");
    check(rows, "N16", await nvda.lastSpokenPhrase());
    await nvda.press("Space");
    const toggled = await nvda.lastSpokenPhrase();
    // "checked" is also inside "not checked", which a toggle that failed would say
    if (check(rows, "N17", toggled))
      expect
        .soft(toggled, 'N17: not "not checked"')
        .not.toMatch(words("not checked"));
    // Escape on a check box reaches the page: NVDA stays in browse mode there
    await nvda.press("Escape");
    // N18's first Shift+Tab lands on Filter Name again, closed since N14: a later focus says its current state, in
    // Firefox too (#1714, Mozilla bug 2107606)
    await nvda.press("Shift+Tab");
    const back = await nvda.lastSpokenPhrase();
    for (let i = 0; i < 2; i++) await nvda.press("Shift+Tab");
    // A silent key would pass the "not": the press must have read Filter Name
    if (check(rows, "N18", await nvda.lastSpokenPhrase())) {
      expect
        .soft(back, "N18: the first Shift+Tab reads Filter Name")
        .toMatch(words("Filter Name"));
      expect
        .soft(back, 'N18: Filter Name, focused again, is not "expanded"')
        .not.toMatch(words("expanded"));
    }
    await nvda.press("Enter");
    const cleared = await nvda.lastSpokenPhrase();
    // Focus lands on Filter Status, whose dialog closed at N18's Escape: its current state
    if (check(rows, "N19", cleared))
      expect
        .soft(cleared, 'N19: Filter Status is not "expanded"')
        .not.toMatch(words("expanded"));
    // The press removed the filter: the page applied the record the press emitted (FILT-09), so the badge is gone
    await expect
      .soft(
        page.getByRole("button", { name: "Clear filter Status: Active" }),
        "N19: the badge is gone",
      )
      .toHaveCount(0);
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.filters);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

// @spec("A11Y-50")
test("a local source: a sort that keeps the line, then a page change", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [], front: {} };
  try {
    await open(page, nvda, "/local.html", rows, testInfo);
    // The skip link, rows per page, search, Reset table, Columns, then the Name sort button
    for (let i = 0; i < 6; i++) await nvda.press("Tab");
    // Enter is captured as a key, never pressed inside a capture (a capture stops speech before it listens, and a press
    // queued inside one waits behind it for ever). The line comes 400 ms after the page handles the key (A11Y-05, a
    // browser timer), so after any phrase at the press it has about 600 ms of the capture's 1 s silence cut-off; a
    // press phrase heard without the line means that margin was too thin. The mount's line is never spoken, so
    // hearing it after the sort is the sort's announcement
    await nvda.press("Enter");
    check(rows, "N20", await nvda.lastSpokenPhrase());
    // The press reached the page: a lost key and a silent table both leave the capture without the line
    await expect
      .soft(
        page.getByRole("columnheader", { name: "Name" }),
        "N20: the press sorted by Name",
      )
      .toHaveAttribute("aria-sort", "ascending");
    // Filter Name, Region, Filter Region, Amount, First page, Previous page, Page 1, then Page 2
    for (let i = 0; i < 8; i++) await nvda.press("Tab");
    await nvda.press("Enter");
    check(rows, "N21", await nvda.lastSpokenPhrase());
    await expect
      .soft(
        page.getByRole("button", { name: "Page 2" }),
        "N21: the press showed page 2",
      )
      .toHaveAttribute("aria-current", "page");
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.local);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

// @spec("A11Y-50")
test("a slow load: loading, Cancel, the stopped state, Try again and a failed load", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [], front: {} };
  // The consumer's next props and its callback calls, as the slow page takes and records them
  const set = (next: object) => setTable(page, next);
  const calls = () =>
    page.evaluate(
      () =>
        (window as unknown as { __calls: { cancel: number; retry: number } })
          .__calls,
    );
  try {
    // Mounted ready with no rows, so each load the consumer starts changes the status region (A11Y-14)
    await open(page, nvda, "/slow-plain.html?status=ready", rows, testInfo);
    // Speech outside an action is never logged, so the consumer's change comes inside a capture (as N6)
    const loading = Date.now();
    const started = await nvda.capture(async () => {
      await set({ status: "loading" });
      await page.waitForTimeout(2000);
    });
    check(rows, "N22", started.spokenPhrase);
    // The still-loading text comes after 6 s of loading, a browser timer; Cancel shows with it (STATE-17). This capture
    // must listen before then: how far into the load it began is in the report, so an N23 that heard nothing because it
    // began late is told apart from a reader that said nothing
    const late = `N23's capture began ${Date.now() - loading} ms after the load started (the text comes at 6000 ms)`;
    testInfo.annotations.push({ type: "timing", description: late });
    console.log(`${testInfo.title}: ${late}`);
    const still = await nvda.capture(async () => {
      await expect(
        page.getByRole("button", { name: "Cancel", exact: true }),
      ).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(2000);
    });
    check(rows, "N23", still.spokenPhrase);
    // The focus step's Ctrl+Home leaves NVDA on this page's first item, the skip link (on sort-plain a heading comes
    // before it, so N5's first Tab reaches it): Tab goes on to All orders, Export, then Cancel (A11Y-31, measured)
    for (let i = 0; i < 3; i++) await nvda.press("Tab");
    check(rows, "N24", await nvda.lastSpokenPhrase());
    // No row reads the press's speech: the consumer's answer is what the row hears
    await nvda.press("Enter", { capture: false });
    await expect
      .poll(async () => (await calls()).cancel, { timeout: 15_000 })
      .toBe(1);
    const stopped = await nvda.capture(async () => {
      await set({ status: "stopped" });
      await page.waitForTimeout(2000);
    });
    // The stopped table is not busy (STATE-04). Not checked in Firefox, which reports the focus before the busy state
    // change it queued with it, so NVDA there says the table's earlier "busy" (#1714, Mozilla bug 2107606)
    if (
      check(rows, "N25", stopped.spokenPhrase) &&
      test.info().project.name !== "firefox"
    )
      expect
        .soft(stopped.spokenPhrase, 'N25: not "busy"')
        .not.toMatch(words("busy"));
    // Cancel went while it had focus: focus is on the table (A11Y-28), which the heard "Orders, table" reads
    await expect
      .soft(
        page.getByRole("table", { name: "Orders" }),
        "N25: the table is focused",
      )
      .toBeFocused();
    await nvda.press("Tab");
    check(rows, "N26", await nvda.lastSpokenPhrase());
    await nvda.press("Enter", { capture: false });
    await expect
      .poll(async () => (await calls()).retry, { timeout: 15_000 })
      .toBe(1);
    const again = await nvda.capture(async () => {
      await set({ status: "loading" });
      await page.waitForTimeout(2000);
    });
    check(rows, "N27", again.spokenPhrase);
    // Try again went while it had focus: focus is on the table (A11Y-30), still loading, so "busy" (STATE-04); the row
    // is not run in Firefox, where NVDA says the table's earlier state (#1714, Mozilla bug 2107606, as N25)
    await expect
      .soft(
        page.getByRole("table", { name: "Orders" }),
        "N27: the table is focused",
      )
      .toBeFocused();
    // The retried load fails: the consumer's answer, inside a capture as N22's. The failed notice is an alert (A11Y-15),
    // said once in the measured runs, and nothing in it moves focus, so focus stays on the table
    const failed = await nvda.capture(async () => {
      await set({ status: "failed" });
      await page.waitForTimeout(2000);
    });
    check(rows, "N28", failed.spokenPhrase);
    await expect
      .soft(
        page.getByRole("table", { name: "Orders" }),
        "N28: the table is still focused",
      )
      .toBeFocused();
    // Try again sits after the failed notice and the region (A11Y-23, STATE-25), so it is the next stop after the table
    await nvda.press("Tab");
    check(rows, "N29", await nvda.lastSpokenPhrase());
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.slow);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

// @spec("A11Y-50")
test("row selection: a row's box, a press and the header box's mixed state", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [], front: {} };
  const box = (name: string) =>
    page.getByRole("checkbox", { name, exact: true });
  try {
    // The page applies each selection callback at once, as an application does
    await open(page, nvda, "/select.html", rows, testInfo);
    // X, NVDA's next check box key in browse mode, reaches the boxes past the skip link, the grips and the links, so
    // no row depends on the tab order (A11Y-31's rows hold that); it moves the reading cursor, not the focus
    await nvda.perform(NVDAKeyCodeCommands.moveToNextCheckbox);
    check(rows, "N30", await nvda.lastSpokenPhrase());
    await nvda.perform(NVDAKeyCodeCommands.moveToNextCheckbox);
    check(rows, "N31", await nvda.lastSpokenPhrase());
    // Space activates the box under the reading cursor; the page applies onselectrow, so the box turns checked
    await nvda.press("Space");
    const selected = await nvda.lastSpokenPhrase();
    // "checked" is also inside "not checked": a press that changed nothing must fail the row
    if (check(rows, "N32", selected))
      expect
        .soft(selected, 'N32: not "not checked"')
        .not.toMatch(words("not checked"));
    // The press reached Beta's box only: a press on the header box would check alpha's too
    await expect
      .soft(box("Select row Beta"), "N32: the row's box is checked")
      .toBeChecked();
    await expect
      .soft(box("Select row alpha"), "N32: the other row's box is not")
      .not.toBeChecked();
    await nvda.perform(NVDAKeyCodeCommands.moveToPreviousCheckbox);
    check(rows, "N33", await nvda.lastSpokenPhrase());
    // From a mixed page the press selects the page (SEL-07), which the page applies
    await nvda.press("Space");
    const all = await nvda.lastSpokenPhrase();
    // "checked" is also inside "not checked" and "half checked"
    if (check(rows, "N34", all))
      for (const wrong of ["not checked", "half checked"])
        expect.soft(all, `N34: not "${wrong}"`).not.toMatch(words(wrong));
    for (const name of ["Select row Beta", "Select row alpha"])
      await expect.soft(box(name), `N34: "${name}" is checked`).toBeChecked();
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.select);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

// @spec("A11Y-50")
test("moving a column: the chooser, a blocked move and two moves later", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [], front: {} };
  // The order of the last oncolumnstate record, as the page keeps it
  const order = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            __calls: { oncolumnstate: { order?: string[] }[] };
          }
        ).__calls.oncolumnstate.at(-1)?.order,
    );
  const later = page.getByRole("button", {
    name: "Move later Name",
    exact: true,
  });
  try {
    // The page applies each oncolumnstate record at once, as an application does
    await open(page, nvda, "/columns.html", rows, testInfo);
    // The reader starts on the heading, the page's first item: the skip link, then Columns
    await nvda.press("Tab");
    await nvda.press("Tab");
    check(rows, "N35", await nvda.lastSpokenPhrase());
    await nvda.press("Enter");
    const opened = await nvda.lastSpokenPhrase();
    // "checked" is also inside "not checked": a box shown unchecked must fail the row
    if (check(rows, "N36", opened))
      expect
        .soft(opened, 'N36: not "not checked"')
        .not.toMatch(words("not checked"));
    await nvda.press("Tab");
    check(rows, "N37", await nvda.lastSpokenPhrase());
    await nvda.press("Tab");
    check(rows, "N38", await nvda.lastSpokenPhrase());
    // The page applies the emitted state, so the move is announced (COL-12) and focus stays on the button (COL-11)
    await nvda.press("Enter");
    const moved = await nvda.lastSpokenPhrase();
    // At position 2 of 3 Name can still move later: a button wrongly blocked must fail the row
    if (check(rows, "N39", moved))
      expect
        .soft(moved, 'N39: not "unavailable"')
        .not.toMatch(words("unavailable"));
    await expect
      .poll(order, { message: "N39: the emitted order" })
      .toEqual(["code", "name", "date"]);
    await expect.soft(later, "N39: focus stays on the button").toBeFocused();
    await nvda.press("Enter");
    const last = await nvda.lastSpokenPhrase();
    // The second move's words replace the first's
    if (check(rows, "N40", last))
      expect
        .soft(last, 'N40: not "position 2 of 3"')
        .not.toMatch(words("position 2 of 3"));
    await expect
      .poll(order, { message: "N40: the emitted order" })
      .toEqual(["code", "date", "name"]);
    // Name is last: the button that kept focus is blocked now (COL-10)
    await expect.soft(later, "N40: focus stays on the button").toBeFocused();
    await expect
      .soft(later, "N40: the button is blocked")
      .toHaveAttribute("aria-disabled", "true");
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.columns);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

// @spec("A11Y-50")
test("a second sorted column: its rank, and the lead header's sort state in the table", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [], front: {} };
  const both = [
    { id: "code", direction: "asc" },
    { id: "name", direction: "asc" },
  ];
  try {
    await open(page, nvda, "/sort-plain.html", rows, testInfo);
    // The consumer's earlier order, sorted by Code; inside a capture, as speech outside an action is never logged, so
    // its row count cannot reach a later row's capture. No row reads it
    await nvda.capture(async () => {
      await setTable(page, { sort: [{ id: "code", direction: "asc" }] });
      await page.waitForTimeout(2000);
    });
    // The skip link, Code, then Name; Shift+Enter in browse mode reaches the page with Shift held (measured in Chrome
    // and Edge), so it adds Name to the order (SORT-02). Uncaptured, as N6's press, so the page is polled
    for (let i = 0; i < 3; i++) await nvda.press("Tab");
    await nvda.press("Shift+Enter", { capture: false });
    await expect.poll(() => sorts(page), { timeout: 15_000 }).toEqual([both]);
    // The consumer's answer: the new order. Its speech (the new description, the row count) is no row's
    await nvda.capture(async () => {
      await setTable(page, { sort: both });
      await page.waitForTimeout(2000);
    });
    await nvda.perform(NVDAKeyCodeCommands.reportCurrentFocus);
    check(rows, "N41", await nvda.lastSpokenPhrase());
    // Only the lead header carries aria-sort (A11Y-03), so the two table rows below hear the page's real state
    await expect
      .soft(
        page.getByRole("columnheader", { name: "Code" }),
        "N42: Code's header is sorted ascending",
      )
      .toHaveAttribute("aria-sort", "ascending");
    await expect
      .soft(
        page.getByRole("columnheader", { name: "Name" }),
        "N43: Name's header has no aria-sort",
      )
      .not.toHaveAttribute("aria-sort");
    await nvda.perform(NVDAKeyCodeCommands.moveToPreviousColumn);
    const lead = await nvda.lastSpokenPhrase();
    // Table navigation reads no description (measured), so "sorted ascending" is aria-sort's, not the description's
    // "sorted ascending, priority 1"
    if (check(rows, "N42", lead))
      expect.soft(lead, 'N42: not "priority"').not.toMatch(words("priority"));
    await nvda.perform(NVDAKeyCodeCommands.moveToNextColumn);
    const second = await nvda.lastSpokenPhrase();
    // N42 heard that table navigation reads aria-sort: a sort word here would be aria-sort on a second header
    if (check(rows, "N43", second))
      expect.soft(second, 'N43: not "sorted"').not.toMatch(words("sorted"));
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.rank);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

/** The onfilters calls the filter dialog page recorded (window.__calls.onfilters). */
const filterCalls = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __calls: { onfilters: unknown[] } }).__calls
        .onfilters,
  );

// @spec("A11Y-50")
test("a find field with no match, a text filter's description and alert, the row count and Clear column filters", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [], front: {} };
  const applied = { name: { kind: "text", text: "Item 1" } };
  try {
    // searchOnEnter and maxLength 6; no ?answer: the test answers each onfilters call as a consumer
    await open(page, nvda, "/filter-dialog.html?enter&max=6", rows, testInfo);
    // The skip link, Filter Name, Filter Status, Filter Kind
    for (let i = 0; i < 4; i++) await nvda.press("Tab");
    await nvda.press("Enter");
    check(rows, "N44", await nvda.lastSpokenPhrase());
    // No option's label holds "q": one key empties the list, and the status says so (FILT-64)
    await nvda.type("q");
    check(rows, "N45", await nvda.lastSpokenPhrase());
    // As in N14: the first Escape only leaves the focus mode the field turned on, and says nothing (measured)
    await nvda.press("Escape", { capture: false });
    await nvda.press("Escape");
    // Filter Status, then Filter Name
    await nvda.press("Shift+Tab");
    await nvda.press("Shift+Tab");
    await nvda.press("Enter");
    check(rows, "N46", await nvda.lastSpokenPhrase());
    // Uncaptured keys check nothing: were the field not focused, they would go to browse mode and N47 would fail unclearly
    await expect(page.getByLabel("Filter Name text")).toBeFocused();
    await nvda.type("Item 1", { capture: false });
    // The seventh character: the text is refused (FILT-03)
    await nvda.type("x");
    check(rows, "N47", await nvda.lastSpokenPhrase());
    await expect
      .soft(page.getByLabel("Filter Name text"), "N47: the field is invalid")
      .toHaveAttribute("aria-invalid", "true");
    // The text is valid again; Enter applies it (FILT-28) and leaves the dialog open (measured). Uncaptured, as N6's
    // press, so the page is polled
    await nvda.press("Backspace", { capture: false });
    await nvda.press("Enter", { capture: false });
    await expect
      .poll(() => filterCalls(page), { timeout: 15_000 })
      .toEqual([applied]);
    // The consumer's answer, as N6's: busy first, then the filter and the one row it leaves
    const { spokenPhrase } = await nvda.capture(async () => {
      await setTable(page, { busy: true });
      await expect(page.getByText("2 rows displayed")).toHaveCount(0);
      await setTable(page, { filters: applied, count: 1, busy: false });
      await page.waitForTimeout(2000);
    });
    check(rows, "N48", spokenPhrase);
    await nvda.press("Escape", { capture: false });
    await nvda.press("Escape");
    // From Filter Name to the control before the region, after the badge (FILT-31)
    await nvda.press("Shift+Tab");
    check(rows, "N49", await nvda.lastSpokenPhrase());
    await nvda.press("Enter");
    check(rows, "N50", await nvda.lastSpokenPhrase());
    // The button hands focus to the table as it goes (A11Y-37), which NVDA read
    await expect
      .soft(page.getByRole("table"), "N50: the table is focused")
      .toBeFocused();
    await expect
      .poll(() => filterCalls(page), {
        message: "N50: onfilters({}) once",
        timeout: 15_000,
      })
      .toEqual([applied, {}]);
    // The consumer's answer: no filter, both rows. Its row count is no row's; inside a capture, as speech outside an
    // action is never logged
    await nvda.capture(async () => {
      await setTable(page, { filters: {}, count: 2 });
      await page.waitForTimeout(2000);
    });
    await expect
      .soft(
        page.getByRole("button", { name: "Clear column filters" }),
        "N50: the button is gone",
      )
      .toHaveCount(0);
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.filterSpeech);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});

// @spec("A11Y-50")
test("the column chooser's find field with no match", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  const rows: Rows = { handled: [], skipped: [], front: {} };
  try {
    // Eight extra columns: the chooser shows its find field (COL-44)
    await open(page, nvda, "/columns.html?many=8", rows, testInfo);
    await nvda.press("Tab");
    await nvda.press("Tab");
    await nvda.press("Enter");
    // No column's label holds "q"
    await nvda.type("q");
    check(rows, "N51", await nvda.lastSpokenPhrase());
    requireFront(rows, "after the last key", testInfo, await settled());
    handledAll(rows, DRIVEN.columnFind);
  } finally {
    await keepLog(nvda, browser, testInfo, rows);
  }
});
