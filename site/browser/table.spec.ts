// The statements of the wide table's keyboard and focus that need an engine (A11Y-12, I18N-03), against
// site/table.html: its tables overflow only because every column is at least 120 px wide (site/src/table.css).
// MEASURED when A11Y-08 was built, not a proof on the current head: with the effect's attribute writes deleted by hand,
// A11Y-12's five rows in three engines gave Chromium failing row 5 (a cell link), WebKit failing rows 2-5, and Firefox
// passing all five.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { open } from "./csp.ts";
import { readOnce } from "./exempt.ts";
import { expectRing, ring, settled, tabKey, visibleNow } from "./reads.ts";
import type { TableWindow } from "./reads.ts";

const region = (page: Page) =>
  page.getByRole("region", { name: "Orders table" });
const exportButton = (page: Page) =>
  page.getByRole("button", { name: "Export", exact: true });

// Where focus is, as the spec's examples name it: the region, or the text of the link or button that has it
const focused = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (element === null || element === document.body) return "the body";
    return element.getAttribute("role") === "region"
      ? "the region"
      : (element.textContent ?? "").trim();
  });

// Opens the page at the viewport's width; the table has to be as the examples say before anything is read
async function start(page: Page, width: number, query = ""): Promise<void> {
  await page.setViewportSize({ width, height: 720 });
  await open(page, `/table.html${query}`);
  await expect(region(page)).toBeVisible();
  await expect(
    page.locator("th").first(),
    "could not check: no headers",
  ).toBeVisible();
  const narrowest = await page
    .locator("th")
    .evaluateAll((cells) =>
      Math.min(...cells.map((cell) => cell.getBoundingClientRect().width)),
    );
  expect(
    narrowest,
    "could not check: a header is under 120 px",
  ).toBeGreaterThanOrEqual(120);
}

// Whether the table is wider than the region, which the example needs to be so (or not)
async function expectOverflow(page: Page, wanted: boolean): Promise<void> {
  const wider = await region(page).evaluate(
    (element) => element.scrollWidth > element.clientWidth,
  );
  expect(
    wider,
    `could not check: the table ${wanted ? "fits" : "overflows"}`,
  ).toBe(wanted);
}

// A11Y-12's "yes" rows need a scroll container, not a clipped box: the statement says "a scroll container whose content
// overflows"
async function expectScroller(page: Page): Promise<void> {
  const overflowX = await region(page).evaluate(
    (element) => getComputedStyle(element).overflowX,
  );
  expect(
    ["auto", "scroll"],
    `could not check: the region's overflow-x is ${overflowX}`,
  ).toContain(overflowX);
}

// One Tab from "Export", the focusable element just before the table; returns where focus is then
async function tabFromExport(page: Page, browserName: string): Promise<string> {
  await exportButton(page).focus();
  await expect(
    exportButton(page),
    "could not check: Export holds no focus",
  ).toBeFocused();
  await page.keyboard.press(tabKey(browserName));
  return focused(page);
}

// The region's element now, to prove later that it is the same one and nothing was remounted
const keep = (page: Page) => region(page).elementHandle();
async function expectSame(page: Page, kept: Awaited<ReturnType<typeof keep>>) {
  const same = await kept?.evaluate(
    (element) =>
      element.isConnected &&
      element === document.querySelector('[role="region"]'),
  );
  expect(same, "could not check: the table was remounted").toBe(true);
}

// The region is a stop: the Tab polls, since the observer's update is not raced
const expectStop = (page: Page, browserName: string) =>
  expect.poll(() => tabFromExport(page, browserName)).toBe("the region");

// The region is no stop: read once, after the frames in which the observer could have set it
async function expectNoStop(page: Page, browserName: string): Promise<void> {
  await settled(page);
  await expect(readOnce(() => tabFromExport(page, browserName))).resolves.toBe(
    "After the table",
  );
}

// @spec("A11Y-12")
test.describe("A11Y-12, the region is in the Tab order exactly while its content overflows", () => {
  test("3 short columns in 1280 px: no", async ({ page, browserName }) => {
    await start(page, 1280);
    await expectOverflow(page, false);
    await expectNoStop(page, browserName);
  });

  test("30 columns in 600 px: yes", async ({ page, browserName }) => {
    await start(page, 600, "?cols=30");
    await expectOverflow(page, true);
    await expectScroller(page);
    await expectStop(page, browserName);
  });

  test("the 30 columns, then 4000 px without a remount: no", async ({
    page,
    browserName,
  }) => {
    await start(page, 600, "?cols=30");
    await expectOverflow(page, true);
    await expectScroller(page);
    await expectStop(page, browserName);
    const kept = await keep(page);
    await page.setViewportSize({ width: 4000, height: 720 });
    await expectSame(page, kept);
    await expectOverflow(page, false);
    await expectNoStop(page, browserName);
  });

  test("3 columns in 600 px, then rerendered with 30: yes", async ({
    page,
    browserName,
  }) => {
    await start(page, 600);
    await expectOverflow(page, false);
    await expectNoStop(page, browserName);
    const kept = await keep(page);
    await page.evaluate(() =>
      (window as unknown as TableWindow).__table.set({ cols: 30 }),
    );
    await expectSame(page, kept);
    await expectOverflow(page, true);
    await expectScroller(page);
    await expectStop(page, browserName);
  });

  test("30 columns with a cell link: Tab from Export lands on the region, the next Tab on Open Beta", async ({
    page,
    browserName,
  }) => {
    await start(page, 600, "?cols=30&link");
    await expectOverflow(page, true);
    await expectScroller(page);
    await expectStop(page, browserName);
    await page.keyboard.press(tabKey(browserName));
    await expect.poll(() => focused(page)).toBe("Open Beta");
  });

  // The application caps the region's height (set through the CSSOM, which the page's policy allows): the region then
  // scrolls its rows vertically, overflow-y computing to auto beside the stylesheet's overflow-x. Chromium and Firefox
  // make such a scroller a Tab stop by themselves; WebKit does not, so there the stop is the component's
  test("3 columns in 1280 px, the region capped at 120 px high by the application: yes", async ({
    page,
    browserName,
  }) => {
    await start(page, 1280);
    await expectOverflow(page, false);
    await expectNoStop(page, browserName);
    await region(page).evaluate((element) => {
      element.style.maxHeight = "120px";
    });
    const tall = await region(page).evaluate((element) => ({
      overflowY: getComputedStyle(element).overflowY,
      over: element.scrollHeight > element.clientHeight,
    }));
    expect(
      tall,
      "could not check: the capped region does not scroll vertically",
    ).toEqual({ overflowY: "auto", over: true });
    await expectStop(page, browserName);
  });

  // A region with no height cap is no stop at a zoom with fractional row heights: scrollHeight and clientHeight are
  // rounded integers and must stay equal for a table that fits (#1702). The zoom is emulated with the device pixel
  // ratio, not the browser's own page zoom
  for (const zoom of [1.25, 1.75])
    for (const [rows, padding, line, used] of [
      ["padding 0.4375rem", "0.4375rem", "", "7px"],
      [
        "padding 0.53125rem and line height 1.37",
        "0.53125rem",
        "1.37",
        "8.5px",
      ],
    ])
      test.describe(`zoom ${String(zoom * 100)} %`, () => {
        test.use({ deviceScaleFactor: zoom });
        test(`3 columns in 1280 px, no height cap, fractional rows (${rows}) at ${String(zoom * 100)} % zoom: no`, async ({
          page,
          browserName,
        }) => {
          await start(page, 1280);
          await page.evaluate(
            ({ padding, line }) => {
              document.documentElement.style.setProperty(
                "--sdt-cell-padding-block",
                padding,
              );
              if (line)
                (
                  document.querySelector("table") as HTMLElement
                ).style.lineHeight = line;
            },
            { padding, line },
          );
          await expectOverflow(page, false);
          // The token reached the cells: without it these rows would repeat the ones above
          await expect(
            page.locator("tbody td").first(),
            "could not check: the cell padding token did not apply",
          ).toHaveCSS("padding-top", used);
          await expectNoStop(page, browserName);
        });
      });

  // The keys scroll the capped region once Tab has reached it: the stop is of no use otherwise. In every engine,
  // WebKit included, where the stop is the component's
  test("3 columns in 1280 px, the region capped at 120 px high: Tab reaches it and ArrowDown scrolls its rows", async ({
    page,
    browserName,
  }) => {
    await start(page, 1280);
    await region(page).evaluate((element) => {
      element.style.maxHeight = "120px";
    });
    await expectStop(page, browserName);
    const top = () => region(page).evaluate((element) => element.scrollTop);
    await expect
      .poll(top, { message: "could not check: it starts at the top" })
      .toBe(0);
    // WebKit drops a press that follows another at once (see pressUntil below): the poll repeats the press
    await expect
      .poll(async () => {
        const position = await top();
        if (position === 0) await page.keyboard.press("ArrowDown");
        return position > 0;
      })
      .toBe(true);
  });

  // The application makes the region no scroll container and lets it keep its width (overflow visible, min-width 0: as
  // without the package stylesheet, whose root is no flex container then): a table wider than it spills out, and the
  // region scrolls nothing
  test("3 columns in 600 px, the region's overflow made visible, then rerendered with 30: no", async ({
    page,
    browserName,
  }) => {
    await start(page, 600);
    await expectNoStop(page, browserName);
    await region(page).evaluate((element) => {
      element.style.overflow = "visible";
      element.style.minWidth = "0";
    });
    await page.evaluate(() =>
      (window as unknown as TableWindow).__table.set({ cols: 30 }),
    );
    await expectOverflow(page, true);
    await expectNoStop(page, browserName);
  });
});

const left = (page: Page) =>
  region(page).evaluate((element) => element.scrollLeft);

// The region's scroll position once it has stopped moving (a smooth scroll is still on its way), NaN while it moves
const settledLeft = async (page: Page): Promise<number> => {
  const before = await left(page);
  await settled(page);
  return (await left(page)) === before ? before : NaN;
};

// WebKit drops arrow presses that follow one another at once. A poll for the position the key must reach repeats the
// press until it has had its effect, and the poll's own intervals space the presses: no fixed wait
const pressUntil =
  (page: Page, key: string, reached: (position: number) => boolean) =>
  async (): Promise<boolean> => {
    const position = await left(page);
    if (!reached(position)) await page.keyboard.press(key);
    return reached(position);
  };

// @spec("A11Y-08")
test("A11Y-08: the arrow keys scroll the focused region sideways", async ({
  page,
  browserName,
}) => {
  await start(page, 600, "?cols=30");
  await expectOverflow(page, true);
  await expectStop(page, browserName);
  await expect
    .poll(() => left(page), {
      message: "could not check: the region starts scrolled",
    })
    .toBe(0);
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await expect
    .poll(pressUntil(page, "ArrowRight", (position) => position > 0))
    .toBe(true);
  let right = NaN;
  await expect
    .poll(async () => {
      right = await settledLeft(page);
      return right > 0;
    })
    .toBe(true);
  await expect
    .poll(pressUntil(page, "ArrowLeft", (position) => position < right))
    .toBe(true);
});

// @spec("I18N-03")
test("I18N-03: under dir=rtl the arrow keys scroll the focused region the way they point", async ({
  page,
  browserName,
}) => {
  await start(page, 600, "?cols=30&dir=rtl");
  await expect(
    page.locator("html"),
    "could not check: the page is not right to left",
  ).toHaveAttribute("dir", "rtl");
  await expectOverflow(page, true);
  await expectStop(page, browserName);
  await expect
    .poll(() => left(page), {
      message: "could not check: the region starts scrolled",
    })
    .toBe(0);
  // Right to left, the columns at the inline end lie to the left: scrollLeft runs from 0 to negative values. A scroll
  // counts from half of WebKit's arrow step (MEASURED: 40 px): WebKit reports -1 for an ArrowLeft at the start of a
  // left-to-right region, which scrolls nothing
  const moved = (position: number) => position <= -20;
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
  await expect.poll(pressUntil(page, "ArrowLeft", moved)).toBe(true);
  let end = NaN;
  await expect
    .poll(async () => {
      end = await settledLeft(page);
      return moved(end);
    })
    .toBe(true);
  await expect
    .poll(pressUntil(page, "ArrowRight", (position) => position > end))
    .toBe(true);
});

// @spec("A11Y-07")
test("A11Y-07: the region shows a visible focus indicator when focused by keyboard", async ({
  page,
  browserName,
}) => {
  await start(page, 600, "?cols=30");
  await expectOverflow(page, true);
  await expectScroller(page);
  const unfocused = await ring(region(page));
  await expectStop(page, browserName);
  await expectRing(region(page), unfocused);
});

// @spec("A11Y-13")
test("A11Y-13: the caption is hidden visually and still names the table", async ({
  page,
}) => {
  await start(page, 1280);
  const caption = page.locator("caption");
  await expect(caption, "could not check: no caption on the page").toHaveCount(
    1,
  );
  const box = await caption.boundingBox();
  expect(box, "could not check: the caption has no box").not.toBeNull();
  expect(box?.width).toBeLessThanOrEqual(1);
  expect(box?.height).toBeLessThanOrEqual(1);
  await expect(
    page.getByRole("table", { name: "Orders", exact: true }),
  ).toBeVisible();
});

// The 25 rows' names as the page gives them: Beta and Gamma first (must match TablePage.svelte; the count is checked
// in startVisible)
const names = Array.from({ length: 25 }, (_, index) =>
  index < 2
    ? ["Beta", "Gamma"][index]
    : `Item ${String(index + 1).padStart(2, "0")}`,
);

// A11Y-16: after each step the visible text and elements equal those before it. The page is the 30 by 25 table with a
// link per row at 600 px; every hover is checked to have happened, every focus to be on the element named. Returns the
// check that nothing appeared: one read, after the frames in which a hover or focus style would have shown
async function startVisible(page: Page) {
  await start(page, 600, "?cols=30&link");
  await expect(page.locator("tbody tr")).toHaveCount(25);
  const before = await visibleNow(page);
  expect(
    before.elements.length,
    "could not check: nothing is visible",
  ).toBeGreaterThan(0);
  return async (message: string) => {
    await settled(page);
    await expect(
      readOnce(() => visibleNow(page)),
      message,
    ).resolves.toEqual(before);
  };
}

// @spec("A11Y-16")
test.describe("A11Y-16, hovering or focusing makes nothing appear", () => {
  async function hoverAll(page: Page, cells: Locator): Promise<void> {
    const unchanged = await startVisible(page);
    await expect(cells, "could not check: 30 cells are not there").toHaveCount(
      30,
    );
    for (let index = 0; index < 30; index++) {
      await cells.nth(index).hover();
      await expect
        .poll(
          () => cells.nth(index).evaluate((cell) => cell.matches(":hover")),
          { message: `could not check: cell ${index + 1} is not hovered` },
        )
        .toBe(true);
      await unchanged(`after hovering cell ${index + 1}`);
    }
  }

  test("every header cell", async ({ page }) => {
    await hoverAll(page, page.locator("thead th"));
  });

  for (const [index, name] of names.entries())
    test(`every cell of the row ${name}`, async ({ page }) => {
      await hoverAll(page, page.locator("tbody tr").nth(index).locator("td"));
    });

  test("the region and each link", async ({ page, browserName }) => {
    const unchanged = await startVisible(page);
    await expectStop(page, browserName);
    await unchanged("after focusing the region");
    for (const name of names) {
      await page.keyboard.press(tabKey(browserName));
      await expect
        .poll(() => focused(page), {
          message: "could not check: the link has no focus",
        })
        .toBe(`Open ${name}`);
      await unchanged(`after focusing Open ${name}`);
    }
  });
});

// @spec("A11Y-10")
test.describe("A11Y-10, the Tab order follows the reading order", () => {
  // The table fits, so the region is no stop (A11Y-12 proves where it sits when it is). Tab on from the start of the page,
  // which must have focus on the body; each Tab must reach the next of `expected`
  async function expectOrder(
    page: Page,
    browserName: string,
    query: string,
    expected: string[],
  ): Promise<void> {
    await start(page, 1280, query);
    await expectOverflow(page, false);
    await expect
      .poll(() => focused(page), {
        message: "could not check: focus is not on the body",
      })
      .toBe("the body");
    // The frames in which the observer could wrongly make the fitting region a stop
    await settled(page);
    for (const [index, name] of expected.entries()) {
      await page.keyboard.press(tabKey(browserName));
      await expect
        .poll(() => focused(page), { message: `Tab ${index + 1}` })
        .toBe(name);
    }
  }
  const links = ["Open Beta", "Edit Beta", "Open Gamma", "Edit Gamma"];

  test("the skip link, Export, then the links of Beta and Gamma", async ({
    page,
    browserName,
  }) => {
    await expectOrder(page, browserName, "?cols=2&rows=2&link&edit", [
      "Skip past table",
      "Export",
      ...links,
      "After the table",
    ]);
  });

  test("with a heading link: the skip link, then All orders", async ({
    page,
    browserName,
  }) => {
    await expectOrder(page, browserName, "?cols=2&rows=2&link&edit&heading", [
      "Skip past table",
      "All orders",
      "Export",
      ...links,
    ]);
  });
});

// @spec("EXP-05")
test.describe("EXP-05, a block in the panels snippet is as wide as the region and lies above it", () => {
  const box = async (locator: Locator) => {
    const found = await locator.boundingBox();
    expect(found, "could not check: no box").not.toBeNull();
    return found!;
  };
  async function boxes(page: Page) {
    return {
      panel: await box(
        page.getByRole("button", { name: "Apply search" }).locator(".."),
      ),
      region: await box(region(page)),
      exported: await box(exportButton(page)),
    };
  }
  function between({
    panel,
    region: r,
    exported,
  }: Awaited<ReturnType<typeof boxes>>): void {
    expect(panel.x).toBe(r.x);
    expect(panel.width).toBe(r.width);
    expect(panel.y).toBeGreaterThanOrEqual(exported.y + exported.height);
    expect(panel.y + panel.height).toBeLessThanOrEqual(r.y);
  }
  test("1280 px, 3 columns", async ({ page }) => {
    await start(page, 1280, "?panels");
    between(await boxes(page));
  });
  test("600 px, 30 columns, the region scrolled to its right end", async ({
    page,
  }) => {
    await start(page, 600, "?panels&cols=30");
    const left = await region(page).evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
      return el.scrollLeft;
    });
    const read = await boxes(page);
    // The row's own claim first, so a break that widens the table's root fails here, not on the precondition below
    expect(read.panel.x).toBeGreaterThanOrEqual(0);
    expect(read.panel.x + read.panel.width).toBeLessThanOrEqual(600);
    between(read);
    expect(left, "could not check: the region did not scroll").toBeGreaterThan(
      0,
    );
  });
});
