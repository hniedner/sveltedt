// What a pointer press on a sort button or a pager button does to the window and to focus in a real engine
// (spec/table.md A11Y-17, A11Y-19), against site/sort.html and site/pager.html: a test passes the consumer's steps
// through window.__table or window.__pager and reads the emits from window.__sorts or window.__pages and __sizes.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readOnce } from "./exempt.ts";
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

// A row: the button pressed, the consumer's props before the press (the pager page's are PAGER), the press, the emit
// it makes, the consumer's props in answer, and what shows once they are painted
interface Row {
  name: string;
  label: string;
  page: "sort" | "pager";
  start?: object;
  act: (page: Page) => Promise<unknown>;
  emit: unknown;
  answer: object;
  painted: (page: Page) => Promise<void>;
}

const pagerStep = (label: string, offset: number, current: string): Row => ({
  name: `press "${label}"`,
  label,
  page: "pager",
  act: (page) => button(page, label).click(),
  emit: offset,
  answer: { offset },
  painted: (page) =>
    expect(button(page, current)).toHaveAttribute("aria-current", "page"),
});

const pressName: Row = {
  name: 'press "Name"',
  label: "Name",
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
    label: "Code",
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
    label: "",
    page: "pager",
    act: (page) => page.getByRole("combobox").selectOption("25"),
    emit: 25,
    answer: { limit: 25, offset: 0 },
    // 95 rows in pages of 25 are four pages; the answer's first is the current one
    painted: async (page) => {
      await expect(button(page, "Page 5")).toHaveCount(0);
      await expect(button(page, "Page 1")).toHaveAttribute(
        "aria-current",
        "page",
      );
    },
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

// Presses and waits for exactly the row's emit
async function press(page: Page, row: Row): Promise<void> {
  await row.act(page);
  await expect.poll(() => emits(page)).toEqual([row.emit]);
}

// Passes the consumer's answer, waits until it is painted, and reads that no other emit came
async function answer(page: Page, row: Row): Promise<void> {
  await (row.page === "sort" ? sortSet : pagerSet)(page, row.answer);
  await row.painted(page);
  await settled(page);
  await expect(readOnce(() => emits(page))).resolves.toEqual([row.emit]);
}

// Puts the window mid-page, well away from both ends, with `target` where `place` puts it, then presses, answers and
// reads that the window did not move: neither its position nor any scroll event in between (a smooth or late scroll,
// or one that comes back)
async function expectNoScroll(
  page: Page,
  row: Row,
  target: Locator,
  place: (el: Element) => void,
): Promise<void> {
  await target.evaluate(place);
  await settled(page);
  const where = () => page.evaluate(() => [scrollX, scrollY]);
  const before = await where();
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          Math.min(
            scrollY,
            document.documentElement.scrollHeight - innerHeight - scrollY,
          ),
        ),
      "could not check: not mid-page",
    )
    .toBeGreaterThan(1000);
  await page.evaluate(() => {
    const win = window as unknown as { __scrolls: number };
    win.__scrolls = 0;
    addEventListener("scroll", () => (win.__scrolls += 1));
  });
  await press(page, row);
  await answer(page, row);
  // Read once after answer()'s two frames: a poll would pass a scroll that comes back
  await expect(readOnce(where)).resolves.toEqual(before);
  await expect(
    readOnce(() =>
      page.evaluate(
        () => (window as unknown as { __scrolls: number }).__scrolls,
      ),
    ),
  ).resolves.toBe(0);
}

// @spec("A11Y-17")
test.describe("A11Y-17, a sort press or a pager intent does not scroll the window", () => {
  for (const row of A11Y17) {
    test(row.name, async ({ page }) => {
      await open(page, row, "long");
      if (row.page === "sort")
        await expect(page.getByRole("row")).toHaveCount(newRows.length + 1);
      // The control in view, so the press itself scrolls nothing
      const target =
        row.page === "sort"
          ? button(page, "Name")
          : page.getByRole("navigation");
      await expectNoScroll(page, row, target, (el) =>
        el.scrollIntoView({ block: "center" }),
      );
    });
  }

  // The component's own focus call (A11Y-19) on a button only half in view: a focus() that may scroll would bring it
  // in. The click lands on the visible half at the mouse, which scrolls nothing itself, on ?nofocus so the browser's own
  // focus-on-click cannot hide the component's
  for (const row of [pressName, pagerStep("Next page", 30, "Page 4")]) {
    test(`${row.name}, half below the window's lower edge, where a click does not focus`, async ({
      page,
    }) => {
      await open(page, row, "long&nofocus");
      const target = button(page, row.label);
      const halfIn: Row = {
        ...row,
        act: async () => {
          const box = await target.boundingBox();
          if (box === null) throw new Error("could not check: no box");
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 4);
        },
      };
      await expectNoScroll(page, halfIn, target, (el) => {
        const box = el.getBoundingClientRect();
        scrollBy(0, box.top + box.height / 2 - innerHeight);
      });
      await expect(target).toBeFocused();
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
    test(`click on "${row.label}"`, async ({ page }) => {
      await open(page, row, "nofocus");
      await expect
        .poll(
          () => page.evaluate(() => document.activeElement === document.body),
          "could not check: focus does not start on the body",
        )
        .toBe(true);
      await press(page, row);
      await expect(button(page, row.label)).toBeFocused();
      await answer(page, row);
      await expect(button(page, row.label)).toBeFocused();
    });
  }
});
