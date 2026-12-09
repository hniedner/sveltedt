// TIME-01 of spec/table.md (section 21), PRD-P2's time budgets on its reference page, site/budget.html: the median of
// 30 runs of a mount, a page swap and a selection change, each from its start to the end of the first frame after it,
// and the same runs with the page's planted slowdown, which must go over the budget. Run by the `budget` step in
// Chromium (playwright.budget.config.ts). The frame log is the one of ROWS-01 and ROWS-02 (rows.spec.ts): a
// ResizeObserver on each tbody, installed before the page loads; here it only counts rows, so it costs less inside the
// measured frame than the name log there. Each test's figures, with the browser's and Svelte's versions, go to
// reports/budget/<action>[-planted].json.
import {
  expect,
  test,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "../csp.ts";
import { BUDGETS, TARGETS } from "./budgets.ts";

type Action = keyof typeof TARGETS;
// One run of a mount or a page swap, in ms on the page's clock
interface Run {
  start: number;
  end: number;
  // Rows drawn when the end task ran, and how many of them were drawn before the change
  drawn: number;
  old: number;
  // Rows the first frame's ResizeObserver counted (-1: no frame was read)
  frame: number;
}
interface Press {
  start: number;
  end: number;
  // The row's box, which the table's click handler sets from `isSelected`, and the header box's mixed state, which
  // only the table's render after the press sets
  checked: boolean;
  mixed: boolean;
}
type Logged = Window & {
  __frames: { at: number; rows: number }[];
  __tag: string | null;
  __old: WeakSet<Element>;
  __elements: Record<string, number>;
  __presses: Press[];
  __run: (next: Record<string, unknown>) => Promise<Run>;
  __budget: { set: (next: Record<string, unknown>) => void };
};

const RUNS = 30;
// The reference page with the given query parts, empty ones left out
const url = (parts: string[]): string =>
  `/budget.html?${parts.filter(Boolean).join("&")}`;
const ROWS = 1000;
// The table's first part and the parts after it (ROWS-02, ROWS-03)
const FIRST = 100;
const PART = 250;

// Installed before every page load of the test
function install(): void {
  const w = window as unknown as Logged;
  w.__frames = [];
  w.__tag = null;
  w.__old = new WeakSet();
  w.__elements = {};
  w.__presses = [];
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries)
      w.__frames.push({
        at: performance.now(),
        rows: entry.target.querySelectorAll("tr").length,
      });
  });
  // Element Timing of the first cell of the first row a run adds: its paint as Chromium reports it, published beside
  // the figures (no assertion reads it)
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as (PerformanceEntry & {
      identifier: string;
      renderTime: number;
    })[])
      w.__elements[entry.identifier] = entry.renderTime;
  }).observe({ type: "element", buffered: true });
  const seen = new WeakSet<Element>();
  new MutationObserver(() => {
    for (const body of document.querySelectorAll("tbody"))
      if (!seen.has(body)) {
        seen.add(body);
        observer.observe(body);
      }
    if (!w.__tag) return;
    // The first row the run draws, once drawn (the box cell holds no text, so its first text cell)
    const row = document.querySelector("tbody tr");
    const cell =
      row && !w.__old.has(row)
        ? [...row.querySelectorAll("td")].find((td) => td.textContent.trim())
        : undefined;
    if (!cell) return;
    cell.setAttribute("elementtiming", w.__tag);
    w.__tag = null;
  }).observe(document, { childList: true, subtree: true });
  // The end of a run: a task posted from the first frame's animation-frame callback, which runs once that frame's
  // rendering step on the main thread (style, layout, paint) is done; the compositor's raster and presentation come
  // after it, which Element Timing's figure shows. Registered before the change, so it runs before the table's own
  // callback that schedules its next part, and its task is queued before that part's
  const afterNextFrame = (then: (end: number) => void): void => {
    requestAnimationFrame(() => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        then(performance.now());
      };
      channel.port2.postMessage(null);
    });
  };
  w.__run = (next) =>
    new Promise((resolve, reject) => {
      // evaluate() has no timeout of its own: a page that draws no frame fails here, named, after 30 s
      setTimeout(() => {
        reject(new Error("no frame within 30 s of the run's start"));
      }, 30_000);
      const old = new Set(document.querySelectorAll("tbody tr"));
      for (const row of old) w.__old.add(row);
      w.__frames.length = 0;
      afterNextFrame((end) => {
        const rows = [...document.querySelectorAll("tbody tr")];
        resolve({
          start,
          end,
          drawn: rows.length,
          old: rows.filter((row) => old.has(row)).length,
          frame: w.__frames[0]?.rows ?? -1,
        });
      });
      const start = performance.now();
      w.__budget.set(next);
    });
  // A press on a row's box: from the click event's time stamp to the end of the first frame after it
  document.addEventListener(
    "click",
    (event) => {
      const box = event.target;
      if (!(box instanceof HTMLInputElement) || !box.closest("tbody")) return;
      afterNextFrame((end) => {
        const head = document.querySelector("thead input[type=checkbox]");
        w.__presses.push({
          start: event.timeStamp,
          end,
          checked: box.checked,
          mixed: head instanceof HTMLInputElement && head.indeterminate,
        });
      });
    },
    { capture: true },
  );
}

// The same pause before every run: two frames and 100 ms, so the run does not start in the wake of the last one
const idle = (page: Page): Promise<void> =>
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

const allDrawn = (page: Page): Promise<unknown> =>
  page.waitForFunction(
    (rows) => document.querySelectorAll("tbody tr").length === rows,
    ROWS,
  );

// The time from a run's start to the frame that showed all its rows, and its first cell's Element Timing paint
const after = (page: Page, run: Run, tag: string) =>
  page.evaluate(
    ({ start, tag, rows }) => {
      const w = window as unknown as Logged;
      const all = w.__frames.find((frame) => frame.rows === rows);
      const paint = w.__elements[tag];
      return {
        allRows: all ? all.at - start : null,
        // 0: Chromium gave no render time
        elementTiming: paint ? paint - start : null,
      };
    },
    { start: run.start, tag, rows: ROWS },
  );

// A mount or a swap must end on the frame with the first part: 100 + k x 250 new rows, below 1000, none of the old,
// and the rows the frame counted still the rows drawn, so the end task did not run after the next part
function checkRun(run: Run, at: number): void {
  const where = `run ${at}: ${JSON.stringify(run)}`;
  expect(run.frame, where).toBe(run.drawn);
  expect(run.old, where).toBe(0);
  expect((run.drawn - FIRST) % PART, where).toBe(0);
  expect(run.drawn, where).toBeGreaterThan(0);
  expect(run.drawn, where).toBeLessThan(ROWS);
}

interface Figures {
  times: number[];
  parts: number[];
  allRows: (number | null)[];
  elementTiming: (number | null)[];
}

async function mounts(page: Page, plant: string): Promise<Figures> {
  const figures: Figures = {
    times: [],
    parts: [],
    allRows: [],
    elementTiming: [],
  };
  for (let at = 0; at < RUNS; at++) {
    await open(page, url(["defer", plant]));
    await idle(page);
    const tag = `mount-${at}`;
    const run = await page.evaluate((tag) => {
      const w = window as unknown as Logged;
      w.__tag = tag;
      return w.__run({ mounted: true });
    }, tag);
    checkRun(run, at);
    await allDrawn(page);
    const late = await after(page, run, tag);
    figures.times.push(run.end - run.start);
    figures.parts.push((run.drawn - FIRST) / PART + 1);
    figures.allRows.push(late.allRows);
    figures.elementTiming.push(late.elementTiming);
  }
  return figures;
}

async function swaps(page: Page, plant: string): Promise<Figures> {
  const figures: Figures = {
    times: [],
    parts: [],
    allRows: [],
    elementTiming: [],
  };
  await open(page, url([plant]));
  await allDrawn(page);
  for (let at = 0; at < RUNS; at++) {
    await idle(page);
    const tag = `swap-${at}`;
    const run = await page.evaluate(
      ({ tag, next }) => {
        const w = window as unknown as Logged;
        w.__tag = tag;
        return w.__run({ page: next });
      },
      { tag, next: (at + 1) % 2 },
    );
    checkRun(run, at);
    await allDrawn(page);
    const late = await after(page, run, tag);
    figures.times.push(run.end - run.start);
    figures.parts.push((run.drawn - FIRST) / PART + 1);
    figures.allRows.push(late.allRows);
    figures.elementTiming.push(late.elementTiming);
  }
  return figures;
}

// 30 presses on the boxes of the first 15 rows: each selected, then each cleared
async function presses(page: Page, plant: string): Promise<Figures> {
  await open(page, url([plant]));
  await allDrawn(page);
  const boxes = page.locator("tbody tr").getByRole("checkbox");
  for (let at = 0; at < RUNS; at++) {
    await idle(page);
    await boxes.nth(at % 15).click();
    await page.waitForFunction(
      (count) => (window as unknown as Logged).__presses.length === count,
      at + 1,
    );
  }
  const logged = await page.evaluate(
    () => (window as unknown as Logged).__presses,
  );
  // The first 15 presses select, the next 15 clear: some rows of the page stay selected until the last
  for (const [at, press] of logged.entries())
    expect(
      { checked: press.checked, mixed: press.mixed },
      `press ${at}: ${JSON.stringify(press)}`,
    ).toEqual({ checked: at < 15, mixed: at < RUNS - 1 });
  return {
    times: logged.map((press) => press.end - press.start),
    parts: [],
    allRows: [],
    elementTiming: [],
  };
}

const MEASURE: Record<Action, (page: Page, plant: string) => Promise<Figures>> =
  {
    mount: mounts,
    swap: swaps,
    select: presses,
  };

// The median of an even count is the mean of the two middle figures
const median = (figures: number[]): number => {
  const sorted = [...figures].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return (sorted[half - 1] + sorted[half]) / 2;
};

const svelte = (
  JSON.parse(
    readFileSync(join("node_modules", "svelte", "package.json"), "utf8"),
  ) as { version: string }
).version;

// The one comparison both tests of an action make: within its budget or not
const within = (action: Action, figure: number): boolean =>
  figure <= BUDGETS[action];

async function measure(
  { page, browser }: { page: Page; browser: Browser },
  testInfo: TestInfo,
  action: Action,
  planted: boolean,
): Promise<Figures & { median: number }> {
  await page.addInitScript(install);
  const plant = planted ? `plant=${action}&ms=${BUDGETS[action]}` : "";
  const figures = await MEASURE[action](page, plant);
  expect(figures.times).toHaveLength(RUNS);
  const result = {
    median: median(figures.times),
    budget: BUDGETS[action],
    target: TARGETS[action],
    chromium: browser.version(),
    svelte,
    ...figures,
  };
  const name = `${action}${planted ? "-planted" : ""}.json`;
  const body = `${JSON.stringify(result, null, 2)}\n`;
  mkdirSync(join("reports", "budget"), { recursive: true });
  writeFileSync(join("reports", "budget", name), body);
  await testInfo.attach(name, { body, contentType: "application/json" });
  return result;
}

// @spec("TIME-01")
test.describe("TIME-01, the median of 30 runs of each action on the reference page stays within its budget", () => {
  for (const action of Object.keys(TARGETS) as Action[]) {
    test(`${action}: within ${BUDGETS[action]} ms`, async ({
      page,
      browser,
    }, testInfo) => {
      // A budget over its target stops the work (PRD-P2), so none is ever set above it
      expect(BUDGETS[action]).toBeLessThanOrEqual(TARGETS[action]);
      const { median } = await measure(
        { page, browser },
        testInfo,
        action,
        false,
      );
      expect(within(action, median), `median ${median} ms`).toBe(true);
    });
    test(`${action}: the page's planted slowdown of ${BUDGETS[action]} ms goes over it`, async ({
      page,
      browser,
    }, testInfo) => {
      const { median, times } = await measure(
        { page, browser },
        testInfo,
        action,
        true,
      );
      // The plant slows every run, so every run holds its time
      expect(Math.min(...times)).toBeGreaterThan(BUDGETS[action]);
      expect(within(action, median), `median ${median} ms`).toBe(false);
    });
  }
});
