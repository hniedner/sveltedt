// LOCAL-47 and LOCAL-48 of spec/local.md (section 8), PRD-P4's time figures on the local reference page,
// site/budget-local.html: the median of 30 runs of a page change, a new sort and a new filter, each from the press (the
// click's time stamp) to the end of the first frame after it, at 10,000 rows within their budgets and with the page's
// planted slowdown over them, and at 100,000 rows measured with no budget. A run ends as a run of TIME-01 ends
// (time.spec.ts): a task posted from the first frame's animation-frame callback, registered in a capture listener of
// the press before the table's own handler runs. Each test's figures go to reports/budget/local[-100k]-<action>
// [-planted].json.
import {
  expect,
  test,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { syntheticRows } from "../../src/dataset.ts";
import { open } from "../csp.ts";
import { openBy } from "../reads.ts";
import { LOCAL_BUDGETS, LOCAL_TARGETS, SVELTE } from "./budgets.ts";
import { RUNS, idle, median, report } from "./harness.ts";

type Action = keyof typeof LOCAL_TARGETS;
// One press, in ms on the page's clock, and what the frame it ended on held
interface Press {
  start: number;
  end: number;
  // Rows drawn when the end task ran, and how many of them were drawn before the press
  drawn: number;
  old: number;
  // Rows the first frame's ResizeObserver counted (-1: no frame was read)
  frame: number;
  // The drawn rows' Name and Department cells, and the header that holds aria-sort with its value
  names: string[];
  departments: string[];
  sorted: string;
}
type Logged = Window & {
  __frames: number[];
  __armed: boolean;
  __presses: Press[];
};

const ROWS = 1000;
// The table's first part and the parts after it (ROWS-02, ROWS-03)
const FIRST = 100;
const PART = 250;
// The page's first Department option, the filter's press
const DEPARTMENT = "Engineering";
const url = (count: number, plant: string): string =>
  `/budget-local.html?${[`rows=${String(count)}`, plant].filter(Boolean).join("&")}`;

// Installed before every page load of the test: a press made while `__armed` is set is logged with the frame it ends on
function install(): void {
  const w = window as unknown as Logged;
  w.__frames = [];
  w.__armed = false;
  w.__presses = [];
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries)
      w.__frames.push(entry.target.querySelectorAll("tr").length);
  });
  const seen = new WeakSet<Element>();
  new MutationObserver(() => {
    for (const body of document.querySelectorAll("tbody"))
      if (!seen.has(body)) {
        seen.add(body);
        observer.observe(body);
      }
  }).observe(document, { childList: true, subtree: true });
  document.addEventListener(
    "click",
    (event) => {
      if (!w.__armed) return;
      w.__armed = false;
      const old = new Set(document.querySelectorAll("tbody tr"));
      w.__frames.length = 0;
      requestAnimationFrame(() => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
          const end = performance.now();
          const heads = [...document.querySelectorAll("thead th")];
          const at = (label: string): number =>
            heads.findIndex((th) => th.textContent.includes(label));
          const rows = [
            ...document.querySelectorAll<HTMLTableRowElement>("tbody tr"),
          ];
          const texts = (label: string): string[] => {
            const index = at(label);
            return rows.map(
              (row) => row.cells[index]?.textContent.trim() ?? "",
            );
          };
          const head = heads.find((th) => th.hasAttribute("aria-sort"));
          w.__presses.push({
            start: event.timeStamp,
            end,
            drawn: rows.length,
            old: rows.filter((row) => old.has(row)).length,
            frame: w.__frames[0] ?? -1,
            names: texts("Name"),
            departments: texts("Department"),
            sorted: head
              ? `${String(heads.indexOf(head))} ${head.getAttribute("aria-sort") ?? ""}`
              : "",
          });
        };
        channel.port2.postMessage(null);
      });
    },
    { capture: true },
  );
}

const allDrawn = (page: Page): Promise<unknown> =>
  page.waitForFunction(
    (rows) => document.querySelectorAll("tbody tr").length === rows,
    ROWS,
  );

// Arms the log, presses, and returns the press once its frame is logged
async function press(
  page: Page,
  click: () => Promise<void>,
  count: number,
): Promise<Press> {
  await idle(page);
  await page.evaluate(() => {
    (window as unknown as Logged).__armed = true;
  });
  await click();
  await page.waitForFunction(
    (count) => (window as unknown as Logged).__presses.length === count,
    count,
  );
  const logged = await page.evaluate(
    () => (window as unknown as Logged).__presses,
  );
  return logged[count - 1];
}

// Every frame a press ends on shows the rows drawn before that the new page keeps and its first part of new rows, or
// a later one, below the page's 1000 rows, as ROWS-02 draws them; and the rows the frame counted are still the rows
// drawn, so the end task ran before the next part
function checkParts(run: Press, where: string): void {
  expect(run.frame, where).toBe(run.drawn);
  expect((run.drawn - run.old - FIRST) % PART, where).toBe(0);
  expect(run.drawn - run.old, where).toBeGreaterThan(0);
  expect(run.drawn, where).toBeLessThan(ROWS);
}

// The source's collator for `en` (createLocalQuery's options)
const collator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "accent",
});

// What each action's page must hold once all its parts are drawn, from the page's own rows: the ids of the second
// and first page, the Names of the first page sorted by Name, and the ids of the first page of the department
function expected(count: number) {
  const rows = syntheticRows(count);
  const ids = rows.map((row) => row.id);
  return {
    count,
    next: ids.slice(ROWS, 2 * ROWS),
    previous: ids.slice(0, ROWS),
    sorted: rows
      .map((row) => row.name)
      .sort((a, b) => collator.compare(a, b))
      .slice(0, ROWS),
    filtered: rows
      .filter((row) => row.department === DEPARTMENT)
      .slice(0, ROWS)
      .map((row) => row.id),
  };
}
type Expected = ReturnType<typeof expected>;

// Opens the page and waits for its first 1000 rows; the pager's line says it holds `count` rows
async function loaded(page: Page, url: string, count: number): Promise<void> {
  await open(page, url);
  await allDrawn(page);
  await expect(
    page.getByRole("navigation", { name: "People pages", exact: true }),
  ).toContainText(`of ${count.toLocaleString("en")} rows`);
}

// The Id, Name and Department cells of every drawn row (outside a run). The caller waits for allDrawn first, so the
// wait for the full count is not capped by the poll's timeout, and the poll reads the drawn page
function drawnPage(
  page: Page,
): Promise<{ ids: string[]; names: string[]; departments: string[] }> {
  return page.evaluate(() => {
    const heads = [...document.querySelectorAll("thead th")];
    const rows = [
      ...document.querySelectorAll<HTMLTableRowElement>("tbody tr"),
    ];
    const texts = (label: string): string[] => {
      const index = heads.findIndex((th) => th.textContent.includes(label));
      return rows.map((row) => row.cells[index]?.textContent.trim() ?? "");
    };
    return {
      ids: texts("Id"),
      names: texts("Name"),
      departments: texts("Department"),
    };
  });
}

// Page change: in one page, Next page and Previous page in turn; each frame shows none of the rows drawn before, and
// the page once drawn is the second page, then the first again
async function pageChanges(
  page: Page,
  url: string,
  want: Expected,
): Promise<Press[]> {
  await loaded(page, url, want.count);
  const runs: Press[] = [];
  for (let at = 0; at < RUNS; at++) {
    const label = at % 2 === 0 ? "Next page" : "Previous page";
    const run = await press(
      page,
      () => page.getByRole("button", { name: label, exact: true }).click(),
      at + 1,
    );
    const where = `run ${String(at)}: ${JSON.stringify({ ...run, names: [], departments: [] })}`;
    checkParts(run, where);
    expect(run.old, where).toBe(0);
    await allDrawn(page);
    await expect
      .poll(async () => (await drawnPage(page)).ids, where)
      .toEqual(at % 2 === 0 ? want.next : want.previous);
    runs.push(run);
  }
  return runs;
}

// New sort: one page load per run, a press on Name; the frame's rows in ascending order of Name, and the page once
// drawn the first 1000 Names of all the rows in that order
async function sorts(
  page: Page,
  url: string,
  want: Expected,
): Promise<Press[]> {
  const runs: Press[] = [];
  for (let at = 0; at < RUNS; at++) {
    await loaded(page, url, want.count);
    const run = await press(
      page,
      () => page.getByRole("button", { name: "Name", exact: true }).click(),
      1,
    );
    const where = `run ${String(at)}: ${JSON.stringify({ ...run, names: run.names.slice(0, 5), departments: [] })}`;
    checkParts(run, where);
    // Name is the second column, after Id
    expect(run.sorted, where).toBe("1 ascending");
    const out = run.names.findIndex(
      (name, i) => i > 0 && collator.compare(run.names[i - 1], name) > 0,
    );
    expect(out, `${where}: row ${String(out)} out of order`).toBe(-1);
    await allDrawn(page);
    await expect
      .poll(async () => (await drawnPage(page)).names, where)
      .toEqual(want.sorted);
    runs.push(run);
  }
  return runs;
}

// New filter: one page load per run, Department's dialog opened, then a press on its first option; every row of the
// frame of that department, and the page once drawn the first 1000 rows of that department, in the given order
async function filters(
  page: Page,
  url: string,
  want: Expected,
): Promise<Press[]> {
  const runs: Press[] = [];
  for (let at = 0; at < RUNS; at++) {
    await loaded(page, url, want.count);
    const dialog = await openBy(
      page.getByRole("button", { name: "Filter Department", exact: true }),
    );
    const option = dialog.getByRole("checkbox", {
      name: DEPARTMENT,
      exact: true,
    });
    const run = await press(page, () => option.click(), 1);
    const where = `run ${String(at)}: ${JSON.stringify({ ...run, names: [], departments: run.departments.slice(0, 5) })}`;
    checkParts(run, where);
    expect(
      run.departments.filter((department) => department !== DEPARTMENT),
      where,
    ).toEqual([]);
    await allDrawn(page);
    await expect
      .poll(async () => (await drawnPage(page)).ids, where)
      .toEqual(want.filtered);
    runs.push(run);
  }
  return runs;
}

const MEASURE: Record<
  Action,
  (page: Page, url: string, want: Expected) => Promise<Press[]>
> = {
  page: pageChanges,
  sort: sorts,
  filter: filters,
};

const within = (action: Action, figure: number): boolean =>
  figure <= LOCAL_BUDGETS[action];

async function measure(
  { page, browser }: { page: Page; browser: Browser },
  testInfo: TestInfo,
  action: Action,
  { count, planted }: { count: number; planted: boolean },
): Promise<{ median: number; times: number[] }> {
  await page.addInitScript(install);
  const plant = planted
    ? `plant=${action}&ms=${String(LOCAL_BUDGETS[action])}`
    : "";
  const runs = await MEASURE[action](page, url(count, plant), expected(count));
  expect(runs).toHaveLength(RUNS);
  const times = runs.map((run) => run.end - run.start);
  const result = {
    rows: count,
    median: median(times),
    // No budget at 100,000 rows (LOCAL-48)
    budget: count === 10_000 ? LOCAL_BUDGETS[action] : null,
    target: count === 10_000 ? LOCAL_TARGETS[action] : null,
    chromium: browser.version(),
    svelte: SVELTE,
    times,
    parts: runs.map((run) => (run.drawn - run.old - FIRST) / PART + 1),
    kept: runs.map((run) => run.old),
  };
  const size = count === 10_000 ? "" : "-100k";
  await report(
    testInfo,
    `local${size}-${action}${planted ? "-planted" : ""}`,
    result,
  );
  return result;
}

// @spec("LOCAL-47")
test.describe("LOCAL-47, the median of 30 runs of each action at 10,000 rows stays within its budget", () => {
  for (const action of Object.keys(LOCAL_TARGETS) as Action[]) {
    test(`${action}: within ${String(LOCAL_BUDGETS[action])} ms`, async ({
      page,
      browser,
    }, testInfo) => {
      // A budget over its target stops the work (PRD-P4), so none is ever set above it
      expect(LOCAL_BUDGETS[action]).toBeLessThanOrEqual(LOCAL_TARGETS[action]);
      const { median } = await measure({ page, browser }, testInfo, action, {
        count: 10_000,
        planted: false,
      });
      expect(within(action, median), `median ${String(median)} ms`).toBe(true);
    });
    test(`${action}: the page's planted slowdown of ${String(LOCAL_BUDGETS[action])} ms goes over it`, async ({
      page,
      browser,
    }, testInfo) => {
      const { median, times } = await measure(
        { page, browser },
        testInfo,
        action,
        { count: 10_000, planted: true },
      );
      // The plant slows every run, so every run holds its time
      expect(Math.min(...times)).toBeGreaterThan(LOCAL_BUDGETS[action]);
      expect(within(action, median), `median ${String(median)} ms`).toBe(false);
    });
  }
});

// @spec("LOCAL-48")
test.describe("LOCAL-48, each action measured at 100,000 rows, with no budget", () => {
  for (const action of Object.keys(LOCAL_TARGETS) as Action[])
    test(`${action} at 100,000 rows`, async ({ page, browser }, testInfo) => {
      // 30 page loads of 100,000 rows take longer than the config's 3 minutes
      test.setTimeout(600_000);
      await measure({ page, browser }, testInfo, action, {
        count: 100_000,
        planted: false,
      });
    });
});
