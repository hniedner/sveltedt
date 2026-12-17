// The column footers that need an engine (spec/table.md section 20: FTR-04, FTR-05 and FTR-09) against
// site/columns.html?footer: Name's footer "2 items", Code with `align: 'end'` and the footer "C", Date's footer a snippet
// ("Latest"). `?widths` gives the page of the column widths (600 px region); the page applies each emitted state.
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  beginDrag,
  centreOf,
  emitted,
  gripOf,
  headerOf,
  set,
} from "./columns-page.ts";
import { listOf, open } from "./csp.ts";
import { axeClean } from "./reads.ts";

const LABELS = ["Name", "Code", "Date"] as const;
type Label = (typeof LABELS)[number];
const FOOTERS: Record<Label, string> = {
  Name: "2 items",
  Code: "C",
  Date: "Latest",
};

// The page opens under the strict policy with its listener (csp.ts): no row may end with a violation
test.afterEach(async ({ page }) => {
  const list = await listOf(page);
  expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
});

// A footer cell, found as a user's tools find it: by its role `cell` and its text
const footerOf = (page: Page, label: Label) =>
  page.getByRole("cell", { name: FOOTERS[label], exact: true });
const separator = (page: Page, label: Label) =>
  page.getByRole("separator", { name: `${label} width`, exact: true });

// The page, with its grip there (so a page that did not load fails on that), then its three footers
async function start(page: Page, query: string) {
  await open(page, `/columns.html?footer${query}`);
  await expect(
    gripOf(page, "Name"),
    "could not check: the page has no grip on Name",
  ).toHaveCount(1);
  for (const label of LABELS)
    await expect(
      footerOf(page, label),
      `the table has no footer cell of ${label}`,
    ).toHaveCount(1);
}

async function boxOf(target: Locator) {
  const found = await target.boundingBox();
  if (found === null)
    throw new Error("could not check: the element has no box");
  return found;
}

// Each footer cell's left edge and width within 1 px of its header cell's, until they are
async function expectUnderHeaders(page: Page, wanted?: Record<Label, number>) {
  for (const label of LABELS)
    await expect
      .poll(
        async () => {
          const head = await boxOf(headerOf(page, label));
          const foot = await boxOf(footerOf(page, label));
          return {
            left: Math.abs(foot.x - head.x) <= 1,
            width: Math.abs(foot.width - head.width) <= 1,
            // The header is the width the row says, so a footer that follows a header nobody sized does not pass
            sized:
              wanted === undefined || Math.abs(head.width - wanted[label]) <= 1,
          };
        },
        { message: `${label}'s footer cell is not under its header cell` },
      )
      .toEqual({ left: true, width: true, sized: true });
}

const WIDTHS = { name: 200, code: 120, date: 120 };

// @spec("FTR-04")
test.describe("FTR-04, each footer cell spans its column: left edge and width within 1 px of the header cell", () => {
  test("columnState.widths given, oncolumnstate applying each next state", async ({
    page,
  }) => {
    await start(page, "&widths");
    await set(page, { columnState: { hidden: [], widths: WIDTHS } });
    await expectUnderHeaders(page, { Name: 200, Code: 120, Date: 120 });
  });

  test("after Right on Name's separator, once the next state is applied", async ({
    page,
  }) => {
    await start(page, "&widths");
    await set(page, { columnState: { hidden: [], widths: WIDTHS } });
    await expectUnderHeaders(page, { Name: 200, Code: 120, Date: 120 });
    await separator(page, "Name").focus();
    await expect(separator(page, "Name")).toBeFocused();
    await separator(page, "Name").press("ArrowRight");
    await expect.poll(() => emitted(page)).toHaveLength(1);
    await expectUnderHeaders(page, { Name: 210, Code: 120, Date: 120 });
  });
});

// A computed style of a cell, polled by the caller
const style = (cell: Locator, property: string) =>
  cell.evaluate(
    (element, name) => getComputedStyle(element).getPropertyValue(name),
    property,
  );
const px = async (cell: Locator, property: string) =>
  parseFloat(await style(cell, property));

// @spec("FTR-05")
test.describe("FTR-05, a footer cell is a cell, bold, padded as the body cells, borderless but for the column edges, aligned as its column", () => {
  test("Name's footer cell has the role cell, and no column header holds its text", async ({
    page,
  }) => {
    await start(page, "");
    await expect(footerOf(page, "Name")).toHaveCount(1);
    await expect(
      page.getByRole("columnheader", { name: /2 items/ }),
    ).toHaveCount(0);
  });

  test("axe over the page: no serious or critical violation", async ({
    page,
  }, testInfo) => {
    await start(page, "");
    await axeClean(page, testInfo);
  });

  test("Name's footer cell: computed font-weight 700 or more", async ({
    page,
  }) => {
    await start(page, "");
    await expect
      .poll(() => px(footerOf(page, "Name"), "font-weight"))
      .toBeGreaterThanOrEqual(700);
  });

  test("Code's footer cell: computed padding 8 px (block) and 10 px (inline)", async ({
    page,
  }) => {
    await start(page, "");
    const code = footerOf(page, "Code");
    await expect
      .poll(async () => ({
        top: await px(code, "padding-top"),
        bottom: await px(code, "padding-bottom"),
        start: await px(code, "padding-inline-start"),
        end: await px(code, "padding-inline-end"),
      }))
      .toEqual({ top: 8, bottom: 8, start: 10, end: 10 });
  });

  test("Name's footer cell: computed border width 0 on all four sides", async ({
    page,
  }) => {
    await start(page, "");
    // The footer is there and drawn before the borders are read, so a table without one fails on that
    await expect(footerOf(page, "Name")).toBeVisible();
    const name = footerOf(page, "Name");
    await expect
      .poll(async () =>
        Promise.all(
          ["top", "right", "bottom", "left"].map((side) =>
            px(name, `border-${side}-width`),
          ),
        ),
      )
      .toEqual([0, 0, 0, 0]);
  });

  test("cellBorders true: the inline-end border of Name's and Code's footer cells is 1 px or more, Date's (the last) 0, and Name's other three edges 0", async ({
    page,
  }) => {
    await start(page, "");
    await set(page, { cellBorders: true });
    const edges = (label: Label, sides: string[]) =>
      Promise.all(
        sides.map((side) => px(footerOf(page, label), `border-${side}-width`)),
      );
    await expect
      .poll(async () => ({
        name:
          (await px(footerOf(page, "Name"), "border-inline-end-width")) >= 1,
        code:
          (await px(footerOf(page, "Code"), "border-inline-end-width")) >= 1,
        date: await px(footerOf(page, "Date"), "border-inline-end-width"),
        // Name's other three edges: top, bottom and inline-start
        nameOthers: await edges("Name", ["top", "bottom", "inline-start"]),
      }))
      .toEqual({ name: true, code: true, date: 0, nameOthers: [0, 0, 0] });
  });

  test("Code's footer cell: computed text-align end or right", async ({
    page,
  }) => {
    await start(page, "");
    await expect
      .poll(async () =>
        ["end", "right"].includes(
          await style(footerOf(page, "Code"), "text-align"),
        ),
      )
      .toBe(true);
  });
});

// @spec("FTR-09")
test.describe("FTR-09, a grip drag over another column's footer cell shows its landing mark and a release moves the column there", () => {
  for (const [over, order] of [
    ["Date", ["code", "date", "name"]],
    ["Code", ["code", "name", "date"]],
  ] as const)
    test(`Name's grip released over ${over}'s footer cell: the landing mark on ${over}'s header cell at its end, then order ${JSON.stringify(order)}`, async ({
      page,
    }) => {
      await start(page, "");
      const drag = await beginDrag(page, gripOf(page, "Name"));
      await drag.moveTo(await centreOf(footerOf(page, over)));
      await expect(
        headerOf(page, over),
        "could not check: the drag over the footer cell shows no landing mark",
      ).toHaveClass(/sdt-drop-end/);
      // The landing is drawn: the drop line (COL-39), a class finds it, it has no role
      await expect(page.locator(".sdt-drop-line")).toHaveCount(1);
      await expect(headerOf(page, "Name")).toHaveClass(/sdt-dragged/);
      // No other mark: the third column's header cell holds neither
      const other = LABELS.find((l) => l !== "Name" && l !== over) as Label;
      await expect(headerOf(page, other)).not.toHaveClass(
        /sdt-drop-(end|start)|sdt-dragged/,
      );
      await drag.release();
      await expect
        .poll(() => emitted(page))
        .toEqual([expect.objectContaining({ order })]);
    });
});
