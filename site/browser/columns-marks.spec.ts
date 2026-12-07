// The marks during a drag of a column's grip (spec/table.md COL-39) against site/columns.html: the source mark on the
// dragged column's header cell, the landing mark at the edge where a release would place it, the end of every drag, and
// how the line is drawn. The marks are the classes `sdt-dragged`, `sdt-drop-end` and `sdt-drop-start` on a header cell.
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
import { listOf, open } from "./csp.ts";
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

// The line of a header cell's landing mark: the pseudo-element that draws it, with the border on each inline side
const lineOf = (cell: Locator) =>
  cell.evaluate((el) => {
    for (const pseudo of ["::after", "::before"]) {
      const style = getComputedStyle(el, pseudo);
      if (style.content === "none" || style.content === "normal") continue;
      const side = (name: string) => ({
        style: style.getPropertyValue(`border-${name}-style`),
        width: parseFloat(style.getPropertyValue(`border-${name}-width`)),
        color: style.getPropertyValue(`border-${name}-color`),
      });
      return {
        pseudo,
        left: side("left"),
        right: side("right"),
        position: style.position,
        // The used offsets from the cell's left and right edges, and the height, against the cell's own
        fromLeft: parseFloat(style.left),
        fromRight: parseFloat(style.right),
        height: parseFloat(style.height),
        cellHeight: el.clientHeight,
        background: style.backgroundImage,
      };
    }
    return null;
  });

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
    const drag = await dragOverDate(page);
    await drag.moveTo(await centreOf(headerOf(page, "Name")));
    await expect.poll(() => marks(page)).toEqual({ Name: SOURCE });
  });

  test("Name's grip over Date's header cell, then below the table: Name sdt-dragged, no landing mark", async ({
    page,
  }) => {
    await start(page);
    const table = await page.getByRole("table").boundingBox();
    if (table === null)
      throw new Error("could not check: the table has no box");
    const drag = await dragOverDate(page);
    await drag.moveTo({
      x: table.x + table.width / 2,
      y: table.y + table.height + 40,
    });
    await expect.poll(() => marks(page)).toEqual({ Name: SOURCE });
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
    expect(
      await page.evaluate(
        ({ x, y }) =>
          document
            .elementFromPoint(x, y)
            ?.closest("th")
            ?.getAttribute("aria-label"),
        point,
      ),
      "could not check: Extra 2 is not in view to rest the pointer on",
    ).toBe("Extra 2");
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
    expect((await marks(page))["Name"]).toBe(SOURCE);
  });
});

// @spec("COL-39")
test.describe("COL-39, every end of a drag clears both marks", () => {
  // The whole drag, marks drawn and taken off, runs under the strict policy: no violation is recorded (PRD-S1)
  test("a release over Date's header cell: none, and no policy violation through the drag", async ({
    page,
  }) => {
    await start(page);
    const drag = await dragOverDate(page);
    await drag.release();
    await frames(page);
    expect(await marks(page)).toEqual({});
    const list = await listOf(page);
    expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
  });

  test("a release below the table: none", async ({ page }) => {
    await start(page);
    const table = await page.getByRole("table").boundingBox();
    if (table === null)
      throw new Error("could not check: the table has no box");
    const drag = await dragOverDate(page);
    await drag.moveTo({
      x: table.x + table.width / 2,
      y: table.y + table.height + 40,
    });
    await drag.release();
    await frames(page);
    expect(await marks(page)).toEqual({});
  });

  test("Escape: none", async ({ page }) => {
    await start(page);
    const drag = await dragOverDate(page);
    await page.keyboard.press("Escape");
    await expect.poll(() => marks(page)).toEqual({});
    await drag.release();
    await frames(page);
    expect(await marks(page)).toEqual({});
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
    await drag.release();
    await frames(page);
    expect(await marks(page)).toEqual({});
  });

  test("Name hidden by the application during the drag: none", async ({
    page,
  }) => {
    await start(page);
    const drag = await dragOverDate(page);
    await set(page, { columnState: { hidden: ["name"] } });
    await expect(page.getByRole("columnheader")).toHaveCount(2);
    await expect.poll(() => marks(page)).toEqual({});
    await drag.release();
    await frames(page);
    expect(await marks(page)).toEqual({});
  });
});

// @spec("COL-39")
test.describe("COL-39, the marks are drawn: a line along the landing edge, nothing moves, the cursor shows the grab", () => {
  // Every engine: the landing line is at least 2 CSS px wide, drawn by a border, which forced colours keep, on one side
  // only, placed against that edge of the cell and as tall as the cell, with no background image: the end edge when the
  // column moves later, the start edge when earlier, the right and left edges swapping under dir="rtl" on the html
  // element. The rendered proof runs in the bundled Chromium, whose forced-colours emulation paints (A11Y-11's stated
  // limits for Firefox and WebKit): "drawn" is A11Y-11's, a screenshot of the cell differs from one of the same cell with
  // its landing mark taken off
  const lines = [
    { dir: "ltr", from: "Name", to: "Date", mark: END, edge: "right" },
    { dir: "ltr", from: "Date", to: "Name", mark: START, edge: "left" },
    { dir: "rtl", from: "Name", to: "Date", mark: END, edge: "left" },
    { dir: "rtl", from: "Date", to: "Name", mark: START, edge: "right" },
  ] as const;
  for (const row of lines)
    test(`${row.dir}, ${row.from}'s grip over ${row.to}'s header cell: a line of at least 2 px along its ${row.edge} edge, a border, drawn in forced colours`, async ({
      page,
    }, testInfo) => {
      await start(page);
      if (row.dir === "rtl")
        await page.evaluate(() => {
          document.documentElement.dir = "rtl";
        });
      const drag = await beginDrag(page, gripOf(page, row.from));
      await drag.moveTo(await centreOf(headerOf(page, row.to)));
      await expect
        .poll(() => marks(page), {
          message: "could not check: the drag shows no marks",
        })
        .toEqual({ [row.from]: SOURCE, [row.to]: row.mark });
      const cell = headerOf(page, row.to);
      const line = await lineOf(cell);
      expect(line, "no pseudo-element draws the landing mark").not.toBeNull();
      const other = row.edge === "right" ? "left" : "right";
      expect(line![row.edge].style).not.toBe("none");
      expect(line![row.edge].width).toBeGreaterThanOrEqual(2);
      expect(line![other].width).toBe(0);
      expect(line!.position).toBe("absolute");
      expect(
        Math.abs(row.edge === "right" ? line!.fromRight : line!.fromLeft),
        `the line is against the ${row.edge} edge`,
      ).toBeLessThanOrEqual(0.5);
      expect(
        Math.abs(line!.height - line!.cellHeight),
        "the line is as tall as the cell",
      ).toBeLessThanOrEqual(1);
      expect(line!.background).toBe("none");
      if (testInfo.project.name !== "chromium") return;
      await page.emulateMedia({ forcedColors: "active" });
      await expect(
        page.evaluate(() => matchMedia("(forced-colors: active)").matches),
        "could not check: forced colours is not on",
      ).resolves.toBe(true);
      // The pointer is held over the cell by the drag, the same for both shots; animations off, as A11Y-11 says
      const shown = await cell.screenshot({ animations: "disabled" });
      await cell.evaluate((el, mark) => el.classList.remove(mark), row.mark);
      const without = await cell.screenshot({ animations: "disabled" });
      expect(shown.equals(without)).toBe(false);
    });

  test("--sdt-control-border set on the root element is the line's colour", async ({
    page,
  }) => {
    await start(page);
    await page.evaluate(() => {
      document.documentElement.style.setProperty(
        "--sdt-control-border",
        "rgb(200, 0, 0)",
      );
    });
    await dragOverDate(page);
    const line = await lineOf(headerOf(page, "Date"));
    expect(line, "no pseudo-element draws the landing mark").not.toBeNull();
    expect(line!.right.color).toBe("rgb(200, 0, 0)");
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
