// LOCAL-49 and LOCAL-50 of spec/local.md (section 9), PRD-P4's memory test: the local data source's reactive wrapper
// on its own page (site/budget-memory.html), held alive, over 10,000 and 100,000 rows of the site's dataset. After
// each step of a fixed sequence of sorts and filters the heap is read after forced collection until two readings
// agree; what the source adds per row between the two sizes (the median of five runs at each) must equal what its
// Int32Arrays hold, and must not grow with the number of query changes. The page's planted faults (one extra kept
// order, one cached search column) must break it. Run by the `budget` step in Chromium (playwright.budget.config.ts).
// The figures go to reports/budget/local-memory[-<plant>].json.
import {
  expect,
  test,
  type Browser,
  type CDPSession,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "../csp.ts";
import { MEMORY_TOLERANCE, SVELTE } from "./budgets.ts";

type Sort = { id: string; direction: "asc" | "desc" }[];
type Filters = Record<string, { kind: "categorical"; selected: string[] }>;
interface Hook {
  start: () => void;
  ask: (sort: Sort, filters: Filters) => number;
  errors: unknown[];
  // The UTF-8 bytes of the rows as JSON
  json: () => number;
}
type Hooked = Window & { memory: Hook; probe?: Int32Array };

const RUNS = 5;
const SIZES = [10_000, 100_000] as const;
const SPAN = SIZES[1] - SIZES[0];

const by = (...ids: string[]): Sort =>
  ids.map((entry) => {
    const [id, direction = "asc"] = entry.split(" ");
    return { id, direction: direction as "asc" | "desc" };
  });
const pick = (id: string, selected: string[]): Filters => ({
  [id]: { kind: "categorical", selected },
});
const DEPARTMENT_4 = ["Engineering", "Finance", "Legal", "Marketing"];
const DEPARTMENT_3 = ["Research", "Sales", "Support"];
const STATUS_2 = ["active", "on leave"];
const STATUS_1 = ["left"];
const THREE = by("name", "salary", "start");
const BOTH = {
  ...pick("department", DEPARTMENT_4),
  ...pick("status", STATUS_2),
};
// The three states the twelve changes cycle through, four times each
const CYCLES = 4;
const CYCLE: { sort: Sort; filters: Filters }[] = [
  { sort: by("salary desc"), filters: pick("department", DEPARTMENT_3) },
  { sort: by("start", "name"), filters: pick("status", STATUS_1) },
  { sort: by("name desc"), filters: BOTH },
];
// Step 0 is the source as created (no sort); steps 1-3 sort by three named columns, 4-5 filter two, 6-17 change both
// twelve times. `sorted`: the columns sorted so far, each of which keeps its ranks
interface Step {
  sort: Sort;
  filters: Filters;
  sorted: number;
}
const STEPS: Step[] = [
  { sort: [], filters: {}, sorted: 0 },
  { sort: by("name"), filters: {}, sorted: 1 },
  { sort: by("name", "salary"), filters: {}, sorted: 2 },
  { sort: THREE, filters: {}, sorted: 3 },
  { sort: THREE, filters: pick("department", DEPARTMENT_4), sorted: 3 },
  { sort: THREE, filters: BOTH, sorted: 3 },
  ...Array.from({ length: CYCLES }, () =>
    CYCLE.map((state) => ({ ...state, sorted: 3 })),
  ).flat(),
];
// From step 4 every kept list is its own array (before it, the filtered positions are the order itself), so what the
// source adds must equal the formula there, not only stay under it
const FIRST_FILTERED = 4;
const FIRST_CYCLE = 6;

// The heap figure: the JS heap and the storage of array buffers, where an Int32Array's elements live
async function reading(cdp: CDPSession): Promise<number> {
  await cdp.send("HeapProfiler.collectGarbage");
  const usage = await cdp.send("Runtime.getHeapUsage");
  return usage.usedSize + usage.backingStorageSize;
}
// Read after forced collection until two readings agree, at most 10 readings
async function settled(cdp: CDPSession): Promise<number> {
  let last = await reading(cdp);
  for (let count = 2; count <= 10; count++) {
    const next = await reading(cdp);
    if (next === last) return next;
    last = next;
  }
  throw new Error("could not check: the heap did not settle in 10 readings");
}
// A held Int32Array of a million elements must show as its 4,000,000 bytes, or the figure misses the kept lists
async function probeStorage(page: Page, cdp: CDPSession): Promise<void> {
  const before = await settled(cdp);
  await page.evaluate(() => {
    (window as unknown as Hooked).probe = new Int32Array(1_000_000);
  });
  const held = (await settled(cdp)) - before;
  await page.evaluate(() => {
    delete (window as unknown as Hooked).probe;
  });
  if (held < 4_000_000 || held > 4_100_000)
    throw new Error(
      `could not check: a held 4,000,000-byte Int32Array moved the heap figure by ${String(held)} bytes`,
    );
}

interface Run {
  // The heap with the rows held and no source
  rows: number;
  // What the source adds at each step, and the rows that pass its filters there
  added: number[];
  passed: number[];
}
async function run(
  browser: Browser,
  rows: number,
  plant: string,
): Promise<Run> {
  const page = await browser.newPage();
  try {
    await open(
      page,
      `/budget-memory.html?rows=${String(rows)}${plant ? `&plant=${plant}` : ""}`,
    );
    const cdp = await page.context().newCDPSession(page);
    await probeStorage(page, cdp);
    const base = await settled(cdp);
    await page.evaluate(() => {
      (window as unknown as Hooked).memory.start();
    });
    const added: number[] = [];
    const passed: number[] = [];
    for (const { sort, filters } of STEPS) {
      passed.push(
        await page.evaluate(
          ([s, f]) => (window as unknown as Hooked).memory.ask(s, f),
          [sort, filters] as const,
        ),
      );
      added.push((await settled(cdp)) - base);
    }
    const errors = await page.evaluate(() =>
      (window as unknown as Hooked).memory.errors.map(String),
    );
    expect(errors, "the source refused no step").toEqual([]);
    // A filter that passed every row or none would keep no positions of its own
    for (const [index, count] of passed.entries())
      if (index >= FIRST_FILTERED) {
        expect(count, `step ${String(index)}: some rows pass`).toBeGreaterThan(
          0,
        );
        expect(count, `step ${String(index)}: not all rows pass`).toBeLessThan(
          rows,
        );
      }
    return { rows: base, added, passed };
  } finally {
    await page.close();
  }
}

const middle = (figures: number[]): number =>
  [...figures].sort((a, b) => a - b)[(figures.length - 1) / 2];

interface Figures {
  // Per step: what the source adds per row between the two sizes, and what its Int32Arrays hold per row
  growth: number[];
  formula: number[];
  // Per cycle state: the growth in the last cycle less the growth in the first
  drift: number[];
  added: Record<number, number[]>;
  rows: Record<number, number>;
}
async function measure(browser: Browser, plant: string): Promise<Figures> {
  const runs: Record<number, Run[]> = { [SIZES[0]]: [], [SIZES[1]]: [] };
  for (let count = 0; count < RUNS; count++)
    for (const rows of SIZES) runs[rows].push(await run(browser, rows, plant));
  const added = Object.fromEntries(
    SIZES.map((rows) => [
      rows,
      STEPS.map((_, index) => middle(runs[rows].map((r) => r.added[index]))),
    ]),
  );
  const growth = STEPS.map(
    (_, index) => (added[SIZES[1]][index] - added[SIZES[0]][index]) / SPAN,
  );
  // 4 bytes per row for each sorted column's ranks and the order, and 4 per filtered row for the positions
  const formula = STEPS.map(
    ({ sorted }, index) =>
      4 * (sorted + 1) +
      (4 *
        (runs[SIZES[1]][0].passed[index] - runs[SIZES[0]][0].passed[index])) /
        SPAN,
  );
  const drift = CYCLE.map(
    (_, state) =>
      growth[FIRST_CYCLE + (CYCLES - 1) * CYCLE.length + state] -
      growth[FIRST_CYCLE + state],
  );
  return {
    growth,
    formula,
    drift,
    added,
    rows: Object.fromEntries(
      SIZES.map((rows) => [rows, middle(runs[rows].map((r) => r.rows))]),
    ),
  };
}

async function report(
  testInfo: TestInfo,
  browser: Browser,
  name: string,
  figures: object,
): Promise<void> {
  const body = `${JSON.stringify(
    {
      ...figures,
      tolerance: MEMORY_TOLERANCE,
      chromium: browser.version(),
      svelte: SVELTE,
    },
    null,
    2,
  )}\n`;
  mkdirSync(join("reports", "budget"), { recursive: true });
  writeFileSync(join("reports", "budget", `${name}.json`), body);
  await testInfo.attach(`${name}.json`, {
    body,
    contentType: "application/json",
  });
}

// PRD-P4's published figures for the site's dataset at each size: the rows' own bytes (the rows-only heap less the
// page's with no rows), their JSON bytes, the cell count, what the source adds after the last step, and per sorted
// column what its first sort allocates (an upper bound on the peak while ranking: the sampled JS heap, objects later
// collected included, every 64 bytes, and the rank and order Int32Arrays it creates, whose storage the sampler does
// not see; ICU's own memory outside the JS heap is not counted)
async function published(browser: Browser, figures: Figures): Promise<object> {
  const empty = await browser.newPage();
  await open(empty, "/budget-memory.html?rows=0");
  const none = await settled(await empty.context().newCDPSession(empty));
  await empty.close();
  const sizes = [];
  for (const rows of SIZES) {
    const page = await browser.newPage();
    await open(page, `/budget-memory.html?rows=${String(rows)}`);
    const cdp = await page.context().newCDPSession(page);
    const json = await page.evaluate(() =>
      (window as unknown as Hooked).memory.json(),
    );
    await page.evaluate(() => {
      (window as unknown as Hooked).memory.start();
    });
    const ranking: Record<string, number> = {};
    for (const id of ["name", "salary", "start"]) {
      await settled(cdp);
      await cdp.send("HeapProfiler.startSampling", {
        samplingInterval: 64,
        includeObjectsCollectedByMajorGC: true,
        includeObjectsCollectedByMinorGC: true,
      });
      await page.evaluate(
        (sort) => (window as unknown as Hooked).memory.ask(sort, {}),
        by(id),
      );
      const { profile } = await cdp.send("HeapProfiler.stopSampling");
      ranking[id] =
        profile.samples.reduce((sum, { size }) => sum + size, 0) + 8 * rows;
    }
    await page.close();
    sizes.push({
      rows,
      rowsBytes: figures.rows[rows] - none,
      jsonBytes: json,
      cells: rows * 16,
      addedBytes: figures.added[rows][STEPS.length - 1],
      rankingAllocatedBytes: ranking,
    });
  }
  return sizes;
}

// The steps whose growth is off the formula by more than the tolerance (steps 0-3: over it)
const off = ({ growth, formula }: Figures): number[] =>
  STEPS.flatMap((_, index) => {
    const excess = growth[index] - formula[index];
    const bad =
      index < FIRST_FILTERED
        ? excess > MEMORY_TOLERANCE
        : Math.abs(excess) > MEMORY_TOLERANCE;
    return bad ? [index] : [];
  });

// @spec("LOCAL-49")
test.describe("LOCAL-49, the source adds only its Int32Arrays, however many queries run", () => {
  test("the growth per row equals the formula at every step and does not drift over the cycles", async ({
    browser,
  }, testInfo) => {
    const figures = await measure(browser, "");
    await report(testInfo, browser, "local-memory", {
      ...figures,
      published: await published(browser, figures),
    });
    expect(off(figures), "steps off the formula").toEqual([]);
    for (const drift of figures.drift)
      expect(
        drift,
        "growth per row, last cycle less first",
      ).toBeLessThanOrEqual(MEMORY_TOLERANCE);
  });
});

// @spec("LOCAL-50")
test.describe("LOCAL-50, a planted extra order and a planted search column break LOCAL-49's check", () => {
  const FILTERED = STEPS.map((_, index) => index).filter(
    (index) => index >= FIRST_FILTERED,
  );
  for (const plant of ["order", "fold"])
    test(`plant ${plant}: every step from the first filter is off the formula`, async ({
      browser,
    }, testInfo) => {
      const figures = await measure(browser, plant);
      await report(testInfo, browser, `local-memory-${plant}`, figures);
      expect(off(figures).filter((index) => index >= FIRST_FILTERED)).toEqual(
        FILTERED,
      );
    });
});
