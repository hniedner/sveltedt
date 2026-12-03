// What a pointer press on a sort button or a pager button does to the window and to focus in a real engine
// (spec/table.md A11Y-17, A11Y-19), against site/sort.html and site/pager.html: a test passes the consumer's steps
// through window.__table or window.__pager and reads the emits from window.__sorts or window.__pages and __sizes.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { settled } from "./reads.ts";

type Emits = { __sorts?: unknown[]; __pages?: unknown[]; __sizes?: unknown[] };
type TestWindow = Window &
  Emits & {
    __table?: { set(props: object): void };
    __pager?: { set(props: object): void };
  };

const sortSet = (page: Page, props: object) =>
  page.evaluate((next) => (window as TestWindow).__table?.set(next), props);
const pagerSet = (page: Page, props: object) =>
  page.evaluate((next) => (window as TestWindow).__pager?.set(next), props);
const emits = (page: Page) =>
  page.evaluate(() => {
    const win = window as TestWindow;
    return [
      ...(win.__sorts ?? []),
      ...(win.__pages ?? []),
      ...(win.__sizes ?? []),
    ];
  });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

// The sort page's 25 rows in a new order, as a consumer's sorted answer: the row count stays the same
const newRows = Array.from({ length: 25 }, (_, index) => {
  const n = String(25 - index).padStart(2, "0");
  return { id: `r${n}`, code: `C${n}`, name: `Item ${n}`, region: "North" };
});
// The consumer's new rows are painted: the first row is the new order's
const sortPainted = (page: Page) =>
  expect(page.getByRole("row").nth(1)).toContainText("C25");
const PAGER = { offset: 20, limit: 10, total: 95 };

interface Row {
  name: string;
  page: "sort" | "pager";
  // The consumer's props before the press (the pager page's are PAGER), the press, the emit it makes, the consumer's props in answer, and what shows once they are painted
  start?: object;
  act: (page: Page) => Promise<void>;
  emit: unknown;
  answer: object;
  painted: (page: Page) => Promise<void>;
}

const pagerStep = (label: string, offset: number, current: string): Row => ({
  name: `press "${label}"`,
  page: "pager",
  act: (page) => button(page, label).click(),
  emit: offset,
  answer: { offset },
  painted: (page) =>
    expect(button(page, current)).toHaveAttribute("aria-current", "page"),
});

const pressName: Row = {
  name: 'press "Name"',
  page: "sort",
  act: (page) => button(page, "Name").click(),
  emit: [{ id: "name", direction: "asc" }],
  answer: { sort: [{ id: "name", direction: "asc" }], rows: newRows },
  painted: sortPainted,
};

const A11Y17: Row[] = [
  pressName,
  {
    name: 'Shift+press "Code"',
    page: "sort",
    start: { sort: [{ id: "name", direction: "asc" }] },
    act: (page) => button(page, "Code").click({ modifiers: ["Shift"] }),
    emit: [
      { id: "name", direction: "asc" },
      { id: "code", direction: "asc" },
    ],
    answer: {
      sort: [
        { id: "name", direction: "asc" },
        { id: "code", direction: "asc" },
      ],
      rows: newRows,
    },
    painted: sortPainted,
  },
  pagerStep("First page", 0, "Page 1"),
  pagerStep("Previous page", 10, "Page 2"),
  pagerStep("Next page", 30, "Page 4"),
  pagerStep("Last page", 90, "Page 10"),
  pagerStep("Page 5", 40, "Page 5"),
  {
    name: "choose another page size",
    page: "pager",
    act: (page) => page.getByRole("combobox").selectOption("25").then(),
    emit: 25,
    answer: { limit: 25, offset: 0 },
    painted: (page) => expect(button(page, "Page 4")).toHaveCount(1),
  },
];

// Mounts the row's page with its starting props: the pager's are offset 20, limit 10, total 95, sizes 10 and 25
async function open(page: Page, row: Row, query: string): Promise<void> {
  if (row.page === "sort") {
    await page.goto(`/sort.html?${query}`);
    if (row.start) await sortSet(page, row.start);
    await expect(button(page, "Name")).toBeVisible();
  } else {
    await page.goto(`/pager.html?${query}`);
    await pagerSet(page, { ...PAGER, sizes: [10, 25], mounted: true });
    await expect(button(page, "Page 3")).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
}

// Presses, waits for exactly the row's emit, passes the consumer's answer and waits until it is painted
async function pressAndAnswer(page: Page, row: Row): Promise<void> {
  await row.act(page);
  await expect.poll(() => emits(page)).toEqual([row.emit]);
  await (row.page === "sort" ? sortSet : pagerSet)(page, row.answer);
  await row.painted(page);
  await settled(page);
  expect(await emits(page)).toEqual([row.emit]);
}

// @spec("A11Y-17")
test.describe("A11Y-17, a sort press or a pager intent does not scroll the window", () => {
  for (const row of A11Y17) {
    test(row.name, async ({ page }) => {
      await open(page, row, "long");
      // The window mid-page, well away from both ends, with the control in view, so the press itself scrolls nothing
      const target: Locator =
        row.page === "sort"
          ? button(page, "Name")
          : page.getByRole("navigation");
      await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await settled(page);
      const where = () => page.evaluate(() => [scrollX, scrollY]);
      const before = await where();
      const room = await page.evaluate(() => [
        scrollY,
        document.documentElement.scrollHeight - innerHeight - scrollY,
      ]);
      expect(
        Math.min(...room),
        "could not check: not mid-page",
      ).toBeGreaterThan(1000);
      // Every scroll event from here on: catches a smooth or late scroll, and one that comes back
      await page.evaluate(() => {
        const win = window as unknown as { __scrolls: number };
        win.__scrolls = 0;
        addEventListener("scroll", () => (win.__scrolls += 1));
      });
      await pressAndAnswer(page, row);
      expect(await where()).toEqual(before);
      expect(
        await page.evaluate(
          () => (window as unknown as { __scrolls: number }).__scrolls,
        ),
      ).toBe(0);
    });
  }
});

// @spec("A11Y-19")
test.describe("A11Y-19, after a pointer press focus is on the button, also where a click does not focus it", () => {
  const rows: Row[] = [
    pressName,
    pagerStep("Next page", 30, "Page 4"),
    pagerStep("Page 5", 40, "Page 5"),
  ];
  for (const row of rows) {
    const label = row.name.replace(/^press "(.*)"$/, "$1");
    test(`click on "${label}"`, async ({ page }) => {
      await open(page, row, "nofocus");
      expect(
        await page.evaluate(() => document.activeElement === document.body),
        "could not check: focus does not start on the body",
      ).toBe(true);
      await pressAndAnswer(page, row);
      await expect(button(page, label)).toBeFocused();
    });
  }
});
