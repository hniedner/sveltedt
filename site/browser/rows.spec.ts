// The statements of spec/table.md section 19 that need an engine (ROWS-01, ROWS-02), against site/table.html with
// ?cols=15: a table of 1000 rows, read frame by frame. A frame is one callback of a ResizeObserver on the body, as the
// section defines it, installed before the page loads and on every tbody that appears; each one logs the first cell of
// every body row it saw. The tests assert on that log, never on a time.
import { expect, test, type Page } from "./fixture.ts";
import { open } from "./csp.ts";

interface Frame {
  names: string[];
  // How many of the rows were drawn before the change
  old: number;
}
type Logged = Window & {
  __frames: Frame[];
  __old: WeakSet<Element>;
  __table: { set: (next: Record<string, unknown>) => void };
};

// The name the page gives its row `index` (0-based): the first cell of site/src/TablePage.svelte
const nameOf = (index: number): string =>
  ["Beta", "Gamma"][index] ?? `Item ${String(index + 1).padStart(2, "0")}`;
const given = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => nameOf(index));

// Opens the page with the frame log installed; `query` is the page's, after cols=15
async function start(page: Page, query: string): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as Logged;
    w.__frames = [];
    w.__old = new WeakSet();
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const rows = [...entry.target.querySelectorAll("tr")];
        w.__frames.push({
          names: rows.map(
            (row) => row.querySelector("td")?.textContent.trim() ?? "",
          ),
          old: rows.filter((row) => w.__old.has(row)).length,
        });
      }
    });
    const seen = new WeakSet<Element>();
    // A tbody is watched from the moment it enters the document, before any frame can show its rows
    new MutationObserver(() => {
      for (const body of document.querySelectorAll("tbody"))
        if (!seen.has(body)) {
          seen.add(body);
          observer.observe(body);
        }
    }).observe(document, { childList: true, subtree: true });
  });
  await open(page, `/table.html?cols=15${query}`);
}

// The change of each row of the examples: the page's rows after `from`, made through window.__table.set, whose every
// call gives all rows new ids. Marks the rows drawn before as old and empties the log first, in the same task.
const CHANGES = [
  {
    name: "a mount with 1000 rows",
    query: "&rows=1000&long",
    oldCount: 0,
    set: { mounted: true },
  },
  {
    name: "rows changes from 25 rows to 1000 rows with new ids",
    query: "&rows=25",
    oldCount: 25,
    set: { rows: 1000 },
  },
];

async function change(
  page: Page,
  kase: (typeof CHANGES)[number],
): Promise<void> {
  // The rows drawn before the change have had their frame, so it is not mistaken for one of the change's
  if (kase.oldCount > 0)
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as Logged).__frames.length),
      )
      .toBeGreaterThan(0);
  await expect(page.locator("tbody tr")).toHaveCount(kase.oldCount);
  await page.evaluate((next) => {
    const w = window as unknown as Logged;
    for (const row of document.querySelectorAll("tbody tr")) w.__old.add(row);
    w.__frames.length = 0;
    w.__table.set(next);
  }, kase.set);
}

// Waits for the frame that shows all 1000 rows, and returns the log from the change to it. A table that never draws
// them fails here with the last frame's count.
async function framesToAll(page: Page): Promise<Frame[]> {
  const count = () =>
    page.evaluate(
      () => (window as unknown as Logged).__frames.at(-1)?.names.length ?? 0,
    );
  await expect.poll(count, { timeout: 30_000 }).toBe(1000);
  return page.evaluate(() => (window as unknown as Logged).__frames);
}

// @spec("ROWS-01")
test.describe("ROWS-01, a table draws every given row, up to 1000, in the order given", () => {
  for (const kase of CHANGES)
    test(`once its rows are all added: ${kase.name}`, async ({ page }) => {
      await start(page, kase.query);
      await change(page, kase);
      const frames = await framesToAll(page);
      const last = frames.at(-1);
      expect(last?.names).toEqual(given(1000));
      // None of the rows drawn before is still there
      expect(last?.old).toBe(0);
    });
});

// A count of new rows that parts can show: none, all 1000, or a first part of 100 and k more parts of 250
const inParts = (count: number): boolean =>
  count === 0 || count === 1000 || (count >= 100 && (count - 100) % 250 === 0);

// @spec("ROWS-02")
test.describe("ROWS-02, more than 250 new rows that come at once are added in parts, in the order given", () => {
  for (const kase of CHANGES)
    test(`${kase.name}: the first frame that shows a new row shows 100 + k x 250 of them, below 1000`, async ({
      page,
    }) => {
      await start(page, kase.query);
      await change(page, kase);
      const frames = await framesToAll(page);
      // Each frame holds a leading run of the given rows
      for (const frame of frames)
        expect(frame.names).toEqual(given(frame.names.length));
      // The new rows only grow, by a first part of 100 and parts of 250
      const added = frames.map((frame) => frame.names.length - frame.old);
      for (const [at, count] of added.entries()) {
        expect(inParts(count), `frame ${at} shows ${count} new rows`).toBe(
          true,
        );
        expect(count).toBeGreaterThanOrEqual(added[at - 1] ?? 0);
      }
      const first = frames.find((frame) => frame.names.length > frame.old);
      const shown = (first?.names.length ?? 0) - (first?.old ?? 0);
      const message = `the first frame that shows a new row shows ${shown}`;
      expect(shown, message).toBeGreaterThan(0);
      expect(inParts(shown), message).toBe(true);
      expect(shown, message).toBeLessThan(1000);
    });
});

// @spec("RND-05")
test.describe("RND-05, a value that throws while the rows are drawn in parts gives the alert", () => {
  // Row 1 is in the first part; rows 300 and 900 come in later parts (ROWS-02)
  for (const at of ["01", "300", "900"])
    test(`a mount of 1000 rows whose value throws for row ${at}`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) =>
        errors.push(`pageerror: ${error.message}`),
      );
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      await open(page, `/table.html?cols=15&rows=1000&throwAt=${at}`);
      await expect(page.getByRole("alert")).toHaveText(
        "This table cannot be shown.",
      );
      await expect(page.getByRole("table")).toHaveCount(0);
      // The site is a production build: the code alone, nothing of the error, and no uncaught error (RND-09, RND-17)
      await expect.poll(() => errors).toEqual(["SvelteDT: rowsUndrawn"]);
    });
});
