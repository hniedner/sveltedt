// The marks during a drag of a column's grip (spec/table.md COL-39) against site/columns.html: the source mark on the
// dragged column's header cell, the landing mark at the edge where a release would place it, the end of every drag, and
// how the drop line is drawn. The marks are the classes `sdt-dragged`, `sdt-drop-end` and `sdt-drop-start` on a header cell;
// the drop line is the element `.sdt-drop-line` in the table's region, while a landing mark exists (it has no role or
// name: it is hidden from assistive technology, so a class finds it).
// `?many` gives 997 more columns ("Extra 1" ...), so the table's region scrolls sideways.
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  beginDrag,
  calls,
  centreOf,
  gripOf,
  headerOf,
  set,
} from "./columns-page.ts";
import { BORDER, computed, EDGE, MUTED } from "./colours.ts";
import { listOf, open } from "./csp.ts";
import { readOnce } from "./exempt.ts";
import { settled as frames } from "./reads.ts";

const SOURCE = "sdt-dragged";
const END = "sdt-drop-end";
const START = "sdt-drop-start";

// Every header cell that holds a mark, by its label (the cell's aria-label), with its marks. "No other mark" is that
// this holds exactly the entries a row names, so a stray mark on any cell of the table fails the row
const marks = (page: Page) =>
  page.evaluate(() => {
    const found: Record<string, string> = {};
    for (const cell of document.querySelectorAll("th")) {
      const held = ["sdt-dragged", "sdt-drop-end", "sdt-drop-start"].filter(
        (name) => cell.classList.contains(name),
      );
      if (held.length > 0)
        found[cell.getAttribute("aria-label") ?? "?"] = held.join(" ");
    }
    return found;
  });

// A cell of Date, in the first body row (the default order shows Name, Code, Date)
const dateCell = (page: Page) =>
  page.getByRole("row").nth(1).getByRole("cell").nth(2);

// The page has its three headers, so a row that finds no grip fails on the grip and not on the page
// The page opens under the strict policy with its listener (csp.ts), so a row can read the violations after a drag
async function start(page: Page, query = "") {
  await open(page, `/columns.html${query}`);
  await expect(
    gripOf(page, "Name"),
    "could not check: the page has no grip on Name",
  ).toHaveCount(1);
}

// Name's grip pressed and moved over Date's header cell; the marks are there before the row goes on, so a row that
// then reads "none" is not a row that never had a mark
async function dragOverDate(page: Page) {
  const drag = await beginDrag(page, gripOf(page, "Name"));
  await drag.moveTo(await centreOf(headerOf(page, "Date")));
  await expect
    .poll(() => marks(page), {
      message: "could not check: the drag over Date shows no marks",
    })
    .toEqual({ Name: SOURCE, Date: END });
  return drag;
}

// The same, with the drop line there before the row goes on, so a row that then reads "no line" is not a row that never
// had one
async function dragWithLine(page: Page) {
  const drag = await dragOverDate(page);
  await expect(dropLine(page), "could not check: no drop line").toHaveCount(1);
  return drag;
}

// The drop line: the one element in the region that draws the landing, hidden from assistive technology (a class finds
// it: it has neither a role nor a name)
const dropLine = (page: Page) =>
  page.getByRole("region").locator('div.sdt-drop-line[aria-hidden="true"]');

// The side that carries the line's border, whichever it is
const lineBorder = (page: Page) =>
  dropLine(page).evaluate((el) => {
    const style = getComputedStyle(el);
    const sides = ["left", "right"].map((side) => ({
      width: parseFloat(style.getPropertyValue(`border-${side}-width`)),
      style: style.getPropertyValue(`border-${side}-style`),
      color: style.getPropertyValue(`border-${side}-color`),
    }));
    return sides.find((side) => side.width > 0) ?? null;
  });

// The line is there (the guard: a row that measures or expects "gone" first fails when no line is drawn), and its box
// matches the contract: centre within 1 px of the landing edge `side` of `cell` (clamped to the table box, and to `floor`,
// the end of the sticky columns, where an edge under them is drawn), top and height within 1 px of the table's
async function expectLine(
  page: Page,
  cell: Locator,
  side: "left" | "right",
  floor = -Infinity,
) {
  await expect(
    cell,
    "could not check: the drag shows no landing mark on the cell",
  ).toHaveClass(/sdt-drop-(start|end)/);
  await expect(
    dropLine(page),
    "no drop line while a landing mark exists",
  ).toHaveCount(1);
  await expect
    .poll(
      async () => {
        const [line, table, edge] = await Promise.all([
          dropLine(page).boundingBox(),
          page.getByRole("table").boundingBox(),
          cell.boundingBox(),
        ]);
        if (line === null || table === null || edge === null) return Infinity;
        const at = side === "left" ? edge.x : edge.x + edge.width;
        const want = Math.min(
          Math.max(at, table.x + 1.5, floor),
          table.x + table.width - 1.5,
        );
        return Math.max(
          Math.abs(line.x + line.width / 2 - want),
          Math.abs(line.y - table.y),
          Math.abs(line.height - table.height),
        );
      },
      { message: "the line's centre, top or height is off the contract" },
    )
    .toBeLessThanOrEqual(1);
}

// A box the clip of expectDrawn can take, "could not check" without one
async function boxOf(cell: Locator) {
  const box = await cell.boundingBox();
  if (box === null) throw new Error("could not check: the cell has no box");
  return box;
}

// "Drawn" is A11Y-11's: a screenshot of the line's clip (`y` and `height` of the clip within the viewport, by default
// 4 px either side of the line) differs from one of the same clip with the line element taken away. The pointer is
// held, the same for both shots
async function expectDrawn(
  page: Page,
  clip: { y: number; height: number; x?: number; width?: number },
) {
  await expect(dropLine(page), "could not check: no drop line").toHaveCount(1);
  const line = await dropLine(page).boundingBox();
  if (line === null) throw new Error("could not check: the line has no box");
  const box = { x: line.x - 4, width: 11, ...clip };
  const shown = await page.screenshot({ clip: box, animations: "disabled" });
  await dropLine(page).evaluate((el) => el.remove());
  const without = await page.screenshot({ clip: box, animations: "disabled" });
  expect(shown.equals(without), "the line is not drawn").toBe(false);
}

// @spec("COL-39")
test.describe("COL-39, a drag shows the dragged column and where a release would place it", () => {
  const rows = [
    {
      title: "Name's grip over Date's header cell",
      from: "Name",
      over: "Date",
      cell: false,
      marked: { Name: SOURCE, Date: END },
    },
    {
      title: "Date's grip over Name's header cell",
      from: "Date",
      over: "Name",
      cell: false,
      marked: { Date: SOURCE, Name: START },
    },
    {
      title: "Name's grip over a body cell of Date",
      from: "Name",
      over: "Date",
      cell: true,
      marked: { Name: SOURCE, Date: END },
    },
  ] as const;
  for (const row of rows)
    test(`${row.title}: ${Object.entries(row.marked)
      .map(([label, mark]) => `${label} ${mark}`)
      .join(", ")}, no other mark, no callback`, async ({ page }) => {
      await start(page);
      const drag = await beginDrag(page, gripOf(page, row.from));
      await drag.moveTo(
        await centreOf(row.cell ? dateCell(page) : headerOf(page, row.over)),
      );
      await expect.poll(() => marks(page)).toEqual(row.marked);
      // No callback of any kind before the release
      const { oncolumnstate, onsort, onfilters, resets } = await calls(page);
      expect({ oncolumnstate, onsort, onfilters, resets }).toEqual({
        oncolumnstate: [],
        onsort: [],
        onfilters: [],
        resets: 0,
      });
    });

  test("Name's grip over Date's header cell, then back over its own: Name sdt-dragged, no landing mark", async ({
    page,
  }) => {
    await start(page);
    const drag = await dragWithLine(page);
    await drag.moveTo(await centreOf(headerOf(page, "Name")));
    await expect.poll(() => marks(page)).toEqual({ Name: SOURCE });
    await expect(dropLine(page)).toHaveCount(0);
  });

  test("Name's grip over Date's header cell, then below the table: Name sdt-dragged, no landing mark", async ({
    page,
  }) => {
    await start(page);
    const table = await page.getByRole("table").boundingBox();
    if (table === null)
      throw new Error("could not check: the table has no box");
    const drag = await dragWithLine(page);
    await drag.moveTo({
      x: table.x + table.width / 2,
      y: table.y + table.height + 40,
    });
    await expect.poll(() => marks(page)).toEqual({ Name: SOURCE });
    await expect(dropLine(page)).toHaveCount(0);
  });

  // ?many: the table's region scrolls sideways; Name's grip rests over Extra 2's header cell, and the region scrolls by
  // 400 px with the pointer still (the table holds no listener on the window, FOOT-02, so a scroll of the page is
  // another matter: the statement's stated limit)
  test("?many, Name's grip over Extra 2's header cell, then the region scrolled by 400 px: the landing mark is on the cell now under the pointer, not on Extra 2's", async ({
    page,
  }) => {
    await start(page, "?many");
    const extra = page.getByRole("columnheader", { name: /^Extra 2(?!\d)/ });
    const drag = await beginDrag(page, gripOf(page, "Name"));
    const point = await centreOf(extra);
    await expect
      .poll(
        () =>
          page.evaluate(
            ({ x, y }) =>
              document
                .elementFromPoint(x, y)
                ?.closest("th")
                ?.getAttribute("aria-label"),
            point,
          ),
        {
          message:
            "could not check: Extra 2 is not in view to rest the pointer on",
        },
      )
      .toBe("Extra 2");
    await drag.moveTo(point);
    await expect
      .poll(() => marks(page), {
        message: "could not check: the drag over Extra 2 shows no landing",
      })
      .toEqual({ Name: SOURCE, "Extra 2": END });
    const region = page.getByRole("region");
    await region.evaluate((el) => {
      el.scrollLeft += 400;
    });
    await expect(
      region.evaluate((el) => el.scrollLeft),
      "could not check: the region did not scroll",
    ).resolves.toBeGreaterThan(0);
    await expect
      .poll(async () => {
        const held = await marks(page);
        const under = await page.evaluate(
          ({ x, y }) =>
            document
              .elementFromPoint(x, y)
              ?.closest("th")
              ?.getAttribute("aria-label") ?? null,
          point,
        );
        return {
          underIsExtra2: under === "Extra 2",
          landing: under === null ? null : held[under],
          marked: Object.keys(held).filter(
            (label) => label !== "Name" && label !== under,
          ),
        };
      })
      .toMatchObject({
        underIsExtra2: false,
        landing: END,
        marked: [],
      });
    await expect.poll(async () => (await marks(page))["Name"]).toBe(SOURCE);
  });
});

// @spec("COL-39")
test.describe("COL-39, every end of a drag clears both marks and the drop line", () => {
  // The whole drag, marks drawn and taken off, runs under the strict policy: no violation is recorded (PRD-S1)
  test("a release over Date's header cell: none, and no policy violation through the drag", async ({
    page,
  }) => {
    await start(page);
    const drag = await dragWithLine(page);
    await drag.release();
    await frames(page);
    await expect(readOnce(() => marks(page))).resolves.toEqual({});
    await expect(dropLine(page)).toHaveCount(0);
    const list = await listOf(page);
    expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
  });

  test("a release below the table: none", async ({ page }) => {
    await start(page);
    const table = await page.getByRole("table").boundingBox();
    if (table === null)
      throw new Error("could not check: the table has no box");
    const drag = await dragWithLine(page);
    await drag.moveTo({
      x: table.x + table.width / 2,
      y: table.y + table.height + 40,
    });
    await drag.release();
    await frames(page);
    await expect(readOnce(() => marks(page))).resolves.toEqual({});
    await expect(dropLine(page)).toHaveCount(0);
  });

  test("Escape: none", async ({ page }) => {
    await start(page);
    const drag = await dragWithLine(page);
    await page.keyboard.press("Escape");
    await expect.poll(() => marks(page)).toEqual({});
    await expect(dropLine(page)).toHaveCount(0);
    await drag.release();
    await frames(page);
    await expect(readOnce(() => marks(page))).resolves.toEqual({});
  });

  test("a cancelled pointer: none", async ({ page }) => {
    await start(page);
    const grip = gripOf(page, "Name");
    await grip.evaluate((el) => {
      el.addEventListener("pointerdown", (event) => {
        (window as unknown as { __pid: number }).__pid = (
          event as PointerEvent
        ).pointerId;
      });
    });
    const drag = await beginDrag(page, grip);
    await drag.moveTo(await centreOf(headerOf(page, "Date")));
    await expect
      .poll(() => marks(page), {
        message: "could not check: the drag over Date shows no marks",
      })
      .toEqual({ Name: SOURCE, Date: END });
    await expect(dropLine(page), "could not check: no drop line").toHaveCount(
      1,
    );
    const pointerId = await page.evaluate(
      () => (window as unknown as { __pid?: number }).__pid,
    );
    expect(pointerId, "could not check: no pointerdown was seen").toBeDefined();
    await grip.evaluate((el, id) => {
      el.dispatchEvent(
        new PointerEvent("pointercancel", { pointerId: id, bubbles: true }),
      );
    }, pointerId);
    await expect.poll(() => marks(page)).toEqual({});
    await expect(dropLine(page)).toHaveCount(0);
    await drag.release();
    await frames(page);
    await expect(readOnce(() => marks(page))).resolves.toEqual({});
  });

  test("Name hidden by the application during the drag: none", async ({
    page,
  }) => {
    await start(page);
    const drag = await dragWithLine(page);
    await set(page, { columnState: { hidden: ["name"] } });
    await expect(page.getByRole("columnheader")).toHaveCount(2);
    await expect.poll(() => marks(page)).toEqual({});
    await expect(dropLine(page)).toHaveCount(0);
    await drag.release();
    await frames(page);
    await expect(readOnce(() => marks(page))).resolves.toEqual({});
  });
});

// @spec("COL-39")
test.describe("COL-39, the drop line: one line along the landing edge at the table's full height, nothing moves, the cursor shows the grab", () => {
  // Every engine: the line's centre is at the landing edge of the marked header cell, the end edge when the column moves
  // later, the start edge when earlier, the physical side swapping under dir="rtl" on the html element; it is as tall
  // as the table, header to footer (the footer on `?footer`)
  const lines = [
    { dir: "ltr", from: "Name", to: "Date", side: "right" },
    { dir: "ltr", from: "Date", to: "Name", side: "left" },
    { dir: "rtl", from: "Name", to: "Date", side: "left" },
    { dir: "rtl", from: "Date", to: "Name", side: "right" },
  ] as const;
  for (const row of lines)
    test(`${row.dir}, ${row.from}'s grip over ${row.to}'s header cell: the line at its ${row.side} edge, from the table's top over its height`, async ({
      page,
    }) => {
      await start(page, "?footer");
      if (row.dir === "rtl")
        await page.evaluate(() => {
          document.documentElement.dir = "rtl";
        });
      const drag = await beginDrag(page, gripOf(page, row.from));
      await drag.moveTo(await centreOf(headerOf(page, row.to)));
      await expectLine(page, headerOf(page, row.to), row.side);
    });

  test("over a body cell of Date and over its footer cell: the line is where it is over Date's header cell", async ({
    page,
  }) => {
    await start(page, "?footer");
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await drag.moveTo(await centreOf(dateCell(page)));
    await expectLine(page, headerOf(page, "Date"), "right");
    await drag.moveTo(
      await centreOf(page.getByRole("cell", { name: "Latest", exact: true })),
    );
    await expectLine(page, headerOf(page, "Date"), "right");
  });

  test("the full page with a detail row open: one line across it, as tall as the table", async ({
    page,
  }) => {
    await open(page, "/full.html");
    await page
      .getByRole("button", { name: /^Details for / })
      .first()
      .click();
    await expect(
      page.getByRole("button", { name: /^Details for / }).first(),
      "could not check: the detail did not open",
    ).toHaveAttribute("aria-expanded", "true");
    const drag = await beginDrag(page, gripOf(page, "Date"));
    await drag.moveTo(await centreOf(headerOf(page, "Code")));
    await expectLine(page, headerOf(page, "Code"), "left");
  });

  for (const dir of ["ltr", "rtl"] as const)
    test(`?many, ${dir}, Name's grip over Extra 2, the region scrolled by 400 px with the pointer still: the line is at the end edge of the cell now under the pointer`, async ({
      page,
    }) => {
      const side = dir === "ltr" ? "right" : "left";
      await start(page, "?many");
      if (dir === "rtl")
        await page.evaluate(() => {
          document.documentElement.dir = "rtl";
        });
      const drag = await beginDrag(page, gripOf(page, "Name"));
      const point = await centreOf(
        page.getByRole("columnheader", { name: /^Extra 2(?!\d)/ }),
      );
      await drag.moveTo(point);
      await expectLine(
        page,
        page.getByRole("columnheader", { name: /^Extra 2(?!\d)/ }),
        side,
      );
      await page.getByRole("region").evaluate(
        (el, by) => {
          el.scrollLeft += by;
        },
        dir === "ltr" ? 400 : -400,
      );
      const under = () =>
        page.evaluate(
          ({ x, y }) =>
            document.elementFromPoint(x, y)?.closest("th")?.ariaLabel ?? "?",
          point,
        );
      await expect.poll(under).not.toBe("Extra 2");
      const now = await under();
      await expectLine(
        page,
        page.getByRole("columnheader", { name: new RegExp(`^${now}(?!\\d)`) }),
        side,
      );
    });

  test("the last column as the target: the line lies inside the table, so the region's scroll size does not grow", async ({
    page,
  }) => {
    await start(page);
    const size = () =>
      page
        .getByRole("region")
        .evaluate((el) => [el.scrollWidth, el.scrollHeight]);
    const before = await size();
    const [table, region] = await page
      .getByRole("region")
      .evaluate((el) => [el.firstElementChild!.clientWidth, el.clientWidth]);
    expect(
      table,
      "could not check: the table does not fill the region",
    ).toBeGreaterThanOrEqual(region - 1);
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await drag.moveTo(await centreOf(headerOf(page, "Date")));
    await expectLine(page, headerOf(page, "Date"), "right");
    // No growth: read once, two frames after the line was seen
    await frames(page);
    await expect(readOnce(size)).resolves.toEqual(before);
  });

  test("every header cell's box during the drag equals its box before it, within 0.5 px", async ({
    page,
  }) => {
    await start(page);
    const labels = ["Name", "Code", "Date"];
    const before = await Promise.all(
      labels.map((label) => headerOf(page, label).boundingBox()),
    );
    await dragOverDate(page);
    const during = await Promise.all(
      labels.map((label) => headerOf(page, label).boundingBox()),
    );
    labels.forEach((label, index) => {
      const was = before[index];
      const is = during[index];
      if (was === null || is === null)
        throw new Error(`could not check: ${label}'s header cell has no box`);
      for (const key of ["x", "y", "width", "height"] as const)
        expect(
          Math.abs(is[key] - was[key]),
          `${label}'s ${key}`,
        ).toBeLessThanOrEqual(0.5);
    });
  });

  // The body text's colour (#870): with no token set the line's colour is a body cell's text colour, and `--sdt-text`
  // set on the root element is its value, a set `--sdt-control-border` notwithstanding
  test("the line is a solid border of 3 px in the body text's colour, --sdt-text when set", async ({
    page,
  }) => {
    await start(page);
    await dragOverDate(page);
    await expect(dropLine(page), "could not check: no drop line").toHaveCount(
      1,
    );
    const text = await dateCell(page).evaluate(
      (el) => getComputedStyle(el).color,
    );
    await expect
      .poll(() => lineBorder(page))
      .toEqual({
        width: 3,
        style: "solid",
        color: text,
      });
    await page.evaluate(() => {
      const root = document.documentElement.style;
      root.setProperty("--sdt-text", "rgb(200, 0, 0)");
      root.setProperty("--sdt-control-muted", "rgb(0, 200, 0)");
      root.setProperty("--sdt-control-border", "rgb(0, 0, 200)");
    });
    await expect
      .poll(() => lineBorder(page))
      .toEqual({
        width: 3,
        style: "solid",
        color: "rgb(200, 0, 0)",
      });
  });

  // COL-39's frame: the `::after` of the dragged header cell, a 2 px dashed border in the controls' muted colour
  const frame = (page: Page) =>
    headerOf(page, "Name").evaluate((el) => {
      const style = getComputedStyle(el, "::after");
      return {
        width: style.borderTopWidth,
        style: style.borderTopStyle,
        color: style.borderTopColor,
      };
    });

  // The frame is read during the drag, after the tokens are set on the root element
  const frameWith = async (page: Page, tokens: Record<string, string>) => {
    await start(page);
    await dragOverDate(page);
    await page.evaluate((set) => {
      for (const [name, value] of Object.entries(set))
        document.documentElement.style.setProperty(name, value);
    }, tokens);
  };

  test("Name's frame is a 2px dashed border in the muted colour", async ({
    page,
  }) => {
    await frameWith(page, {});
    await expect
      .poll(() => frame(page))
      .toEqual({
        width: "2px",
        style: "dashed",
        color: await computed(page, EDGE),
      });
  });

  for (const [set, tokens, colour] of [
    ["--sdt-control-border", { "--sdt-control-border": BORDER }, BORDER],
    [
      "--sdt-control-muted and another colour as --sdt-control-border",
      { "--sdt-control-muted": MUTED, "--sdt-control-border": BORDER },
      MUTED,
    ],
  ] as const)
    test(`${set} set on the root element: Name's frame's colour is ${set.split(" ")[0]}'s value`, async ({
      page,
    }) => {
      await frameWith(page, tokens);
      await expect.poll(async () => (await frame(page)).color).toBe(colour);
    });

  // "Drawn" in the default colours in every engine; in forced colours (which keep a border) in the bundled Chromium,
  // whose emulation paints (A11Y-11's stated limits for Firefox and WebKit)
  test("the line is drawn in the default colours", async ({ page }) => {
    await start(page);
    await dragOverDate(page);
    await expectDrawn(page, await boxOf(headerOf(page, "Date")));
  });

  test("the line is drawn in forced colours", async ({ page }, testInfo) => {
    if (testInfo.project.name !== "chromium") return; // A11Y-11's limit
    await start(page);
    await page.emulateMedia({ forcedColors: "active" });
    await expect(
      page.evaluate(() => matchMedia("(forced-colors: active)").matches),
      "could not check: forced colours is not on",
    ).resolves.toBe(true);
    await dragOverDate(page);
    await expectDrawn(page, await boxOf(headerOf(page, "Date")));
  });

  // The full page: Name is sticky (FULL-05); the region is scrolled so that Code's start edge lies under it, and Date's
  // grip is over Code's visible part, so the column would land at Code's start edge: the line stops at the sticky end
  test("a sticky column over the landing edge: the line stops at the sticky column's end edge, drawn", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 400, height: 640 });
    await open(page, "/full.html");
    await expect(
      gripOf(page, "Date"),
      "could not check: the full page has no grip on Date",
    ).toHaveCount(1);
    const region = page.getByRole("region");
    await region.evaluate((el) => {
      el.scrollLeft = 60;
    });
    await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBe(60);
    const name = await headerOf(page, "Name").boundingBox();
    const code = await headerOf(page, "Code").boundingBox();
    if (name === null || code === null)
      throw new Error("could not check: no header box");
    const floor = name.x + name.width;
    expect(
      code.x,
      "could not check: Code's start edge is not under Name",
    ).toBeLessThan(floor);
    const drag = await beginDrag(page, gripOf(page, "Date"));
    // 51 px after the sticky end: past COL-47's start zone, so the held pointer scrolls nothing
    await drag.moveTo({ x: floor + 51, y: code.y + code.height / 2 });
    await expectLine(page, headerOf(page, "Code"), "left", floor);
    // Scrolled on under the still pointer, Code stays under it: the line stays at the sticky end
    await region.evaluate((el) => {
      el.scrollLeft += 10;
    });
    await expectLine(page, headerOf(page, "Code"), "left", floor);
    // The clip lies over Name only (3 px before its end, where the line's start half is): a line painted under the
    // sticky cell is not drawn there
    const overName = { x: floor - 3, width: 3 };
    await expectDrawn(page, { ...overName, y: name.y, height: name.height });
  });

  // The sticky header (STK-01): the document is scrolled so the header is stuck at `stickyTop`; the line spans the table's
  // box, beyond the viewport's top, and is drawn over the stuck header
  test("?stickyHeader, the document scrolled so the header is stuck: the line spans the table and is drawn over the stuck header", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 800, height: 400 });
    await start(page, "?stickyHeader");
    // The page is two rows tall: a spacer after the table lets the document scroll (the header sticks while its offset and
    // height are at most 30 % of the viewport, STK-04)
    await page.evaluate(() => {
      const spacer = document.createElement("div");
      spacer.style.height = "2000px";
      document.querySelector("main")?.append(spacer);
      window.scrollTo(0, 50);
    });
    await expect
      .poll(async () => (await headerOf(page, "Date").boundingBox())?.y)
      .toBe(48);
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await drag.moveTo(await centreOf(headerOf(page, "Date")));
    await expectLine(page, headerOf(page, "Date"), "right");
    const header = await headerOf(page, "Date").boundingBox();
    if (header === null) throw new Error("could not check: no header box");
    await expectDrawn(page, { y: header.y, height: header.height });
  });

  test("Name's grip: cursor grabbing during the drag, grab after it", async ({
    page,
  }) => {
    await start(page);
    const cursor = () =>
      gripOf(page, "Name").evaluate((el) => getComputedStyle(el).cursor);
    const drag = await dragOverDate(page);
    await expect.poll(cursor).toBe("grabbing");
    await drag.release();
    await expect.poll(cursor).toBe("grab");
  });
});
