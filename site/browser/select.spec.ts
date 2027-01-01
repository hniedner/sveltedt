// The real-browser statements of row selection and child rows, and THEME-20, against
// site/select.html: rows r1 "Beta" and r2 "alpha", the columns Name, Code and Date, a box column and a details column.
// The page applies every callback as an application does, unless `?still` is given, where the selection callbacks
// change nothing; `?nodetail` drops the details column. A test sets `rows`, `selected`, `expanded` and `columnState`.
import {
  expect,
  test,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";
import { pressDisabled, readOnce } from "./exempt.ts";
import {
  beginDrag,
  centreOf,
  chooser,
  columnsButton,
  gripOf,
  set,
} from "./columns-page.ts";
import { computed, STRIPE } from "./colours.ts";
import { openBy, pressLabel, settled, shiftTabKey, tabKey } from "./reads.ts";
import { pressTab } from "./tab-walk.ts";

type SelectWindow = Window & {
  __calls: {
    onselectrow: unknown[];
    onselectpage: unknown[];
    onsize: number[];
    onexpand: unknown[];
    oncolumnstate: unknown[];
    submits: number;
  };
};
type Calls = Omit<SelectWindow["__calls"], "submits">;
// Every call the page recorded, read after two frames, so a second call the same press caused would be there too
const calls = async (page: Page) => {
  await settled(page);
  return page.evaluate(() => (window as unknown as SelectWindow).__calls);
};
// The row's steps made the calls `next` of `key` and no more: a call is waited for, then the calls are read once two
// frames later, so a late or second call would be there too (a poll would pass at its first matching read)
async function expectCalls<K extends keyof Calls>(
  page: Page,
  key: K,
  next: Calls[K],
) {
  if (next.length > 0)
    await expect
      .poll(() =>
        page.evaluate(
          (name) => (window as unknown as SelectWindow).__calls[name],
          key,
        ),
      )
      .toEqual(next);
  await expect(readOnce(async () => (await calls(page))[key])).resolves.toEqual(
    next,
  );
}

const pageBox = (page: Page) =>
  page.getByRole("checkbox", {
    name: "Select all rows on this page",
    exact: true,
  });
const rowBox = (page: Page, name: string) =>
  page.getByRole("checkbox", { name: `Select row ${name}`, exact: true });
// What a box shows: `checked`, and `mixed` for `indeterminate` (mixed is indeterminate and not checked)
const shown = (box: Locator) =>
  box.evaluate((el: HTMLInputElement) => ({
    checked: el.checked,
    mixed: el.indeterminate,
  }));
const NOT = { checked: false, mixed: false };
const CHECKED = { checked: true, mixed: false };
const MIXED = { checked: false, mixed: true };

// @spec("SEL-05")
test.describe("SEL-05, a box shows only what isSelected says, also after a press", () => {
  test("callbacks change nothing; press Select row Beta: not checked", async ({
    page,
  }) => {
    await page.goto("/select.html?still");
    await rowBox(page, "Beta").click();
    await expectCalls(page, "onselectrow", [{ rowId: "r1", selected: true }]);
    await expect(readOnce(() => shown(rowBox(page, "Beta")))).resolves.toEqual(
      NOT,
    );
    // Until isSelected does: an answer that comes later is shown
    await set(page, { selected: ["r1"] });
    await expect.poll(() => shown(rowBox(page, "Beta"))).toEqual(CHECKED);
  });

  test("callbacks change nothing; press the header box: not checked, not mixed", async ({
    page,
  }) => {
    await page.goto("/select.html?still");
    await pageBox(page).click();
    await expectCalls(page, "onselectpage", [true]);
    await expect(readOnce(() => shown(pageBox(page)))).resolves.toEqual(NOT);
  });

  // A second press, which the application answers by clearing r1 at once, shows the box cleared. The pressed box is
  // read once: the press itself already toggles it, so a poll would pass before isSelected's answer is drawn
  test("onselectrow selects r1; press Select row Beta: checked", async ({
    page,
  }) => {
    await page.goto("/select.html");
    await rowBox(page, "Beta").click();
    await expectCalls(page, "onselectrow", [{ rowId: "r1", selected: true }]);
    await expect(readOnce(() => shown(rowBox(page, "Beta")))).resolves.toEqual(
      CHECKED,
    );
    await rowBox(page, "Beta").click();
    await expectCalls(page, "onselectrow", [
      { rowId: "r1", selected: true },
      { rowId: "r1", selected: false },
    ]);
    await expect(readOnce(() => shown(rowBox(page, "Beta")))).resolves.toEqual(
      NOT,
    );
  });

  test("onselectpage selects r1 and r2; press the header box: checked, and both row boxes checked", async ({
    page,
  }) => {
    await page.goto("/select.html");
    await pageBox(page).click();
    await expectCalls(page, "onselectpage", [true]);
    await expect(readOnce(() => shown(pageBox(page)))).resolves.toEqual(
      CHECKED,
    );
    await expect.poll(() => shown(rowBox(page, "Beta"))).toEqual(CHECKED);
    await expect.poll(() => shown(rowBox(page, "alpha"))).toEqual(CHECKED);
    // A second press, which the application answers by clearing both rows at once, shows every box cleared
    await pageBox(page).click();
    await expectCalls(page, "onselectpage", [true, false]);
    await expect(readOnce(() => shown(pageBox(page)))).resolves.toEqual(NOT);
    for (const box of [rowBox(page, "Beta"), rowBox(page, "alpha")])
      await expect.poll(() => shown(box)).toEqual(NOT);
  });

  test("r1 selected, callbacks change nothing; press the header box: mixed", async ({
    page,
  }) => {
    await page.goto("/select.html?still");
    await set(page, { selected: ["r1"] });
    await expect
      .poll(() => shown(pageBox(page)), "could not check: the box is not mixed")
      .toEqual(MIXED);
    await pageBox(page).click();
    await expectCalls(page, "onselectpage", [true]);
    await expect(readOnce(() => shown(pageBox(page)))).resolves.toEqual(MIXED);
  });

  test("no rows on the page; press the header box: not checked, not mixed, still focusable", async ({
    page,
  }) => {
    await page.goto("/select.html?still");
    await set(page, { rows: [] });
    await expect(
      rowBox(page, "Beta"),
      "could not check: the rows are still there",
    ).toHaveCount(0);
    // aria-disabled: Playwright takes the box for not enabled, so the press is forced
    await pressDisabled(pageBox(page));
    await expectCalls(page, "onselectpage", []);
    await expect(readOnce(() => shown(pageBox(page)))).resolves.toEqual(NOT);
    // Focus by script, not by the click: WebKit does not focus a clicked control
    await pageBox(page).focus();
    await expect(pageBox(page)).toBeFocused();
  });
});

// @spec("SEL-16")
test.describe("SEL-16, a press on a refused box emits nothing and leaves what isSelected says", () => {
  // aria-disabled: Playwright takes the box for not enabled, so a press is forced
  for (const [input, selected, after] of [
    ["click", [], NOT],
    ["Space, with focus on the box", [], NOT],
    ["Shift and click", [], NOT],
    ["Shift and Space, with focus on the box", [], NOT],
    ["click", ["r1"], CHECKED],
  ] as const)
    test(`r1 refused, selected ${selected.join(", ") || "none"}; ${input} on Select row Beta: no call`, async ({
      page,
    }) => {
      await page.goto("/select.html?refuse=r1");
      if (selected.length > 0) {
        await set(page, { selected: [...selected] });
        await expect.poll(() => shown(rowBox(page, "Beta"))).toEqual(after);
      }
      const beta = rowBox(page, "Beta");
      if (input.includes("Space")) {
        await beta.focus();
        await page.keyboard.press(
          input.startsWith("Shift") ? "Shift+Space" : "Space",
        );
      } else
        await pressDisabled(beta, {
          modifiers: input.startsWith("Shift") ? ["Shift"] : [],
        });
      const { onselectrow, onselectpage } = await calls(page);
      expect({ onselectrow, onselectpage }).toEqual({
        onselectrow: [],
        onselectpage: [],
      });
      await expect(readOnce(() => shown(beta))).resolves.toEqual(after);
    });

  test("r1 refused; a press on the label of Select row Beta: no call, not checked", async ({
    page,
  }) => {
    await page.goto("/select.html?refuse=r1");
    await pressLabel(page, rowBox(page, "Beta"));
    await expectCalls(page, "onselectrow", []);
    await expect(readOnce(() => shown(rowBox(page, "Beta")))).resolves.toEqual(
      NOT,
    );
  });

  test('r1 refused; Shift and Tab from "Details for Beta" lands on Select row Beta', async ({
    page,
    browserName,
  }) => {
    await page.goto("/select.html?refuse=r1");
    await page.getByRole("button", { name: "Details for Beta" }).focus();
    await page.keyboard.press(shiftTabKey(browserName));
    await expect(rowBox(page, "Beta")).toBeFocused();
  });

  // A screen reader's press is a click that moves no focus and has no pointer (detail 0)
  test("r1 refused; Shift and Space on Select row Beta, then a click with no pointer on Select row alpha: no range", async ({
    page,
  }) => {
    await page.goto("/select.html?refuse=r1");
    await rowBox(page, "Beta").focus();
    await page.keyboard.press("Shift+Space");
    await rowBox(page, "alpha").dispatchEvent("click", { detail: 0 });
    await expectCalls(page, "onselectrow", [{ rowId: "r2", selected: true }]);
  });
});

// @spec("SEL-17")
test.describe("SEL-17, a box with aria-disabled is drawn at half opacity unless it has keyboard focus", () => {
  test("r1 refused: Select row Beta 0.5 at rest and 1 by Shift and Tab; alpha 1; Beta's cell and label 1", async ({
    page,
    browserName,
  }) => {
    await page.goto("/select.html?refuse=r1");
    const beta = rowBox(page, "Beta");
    await expect(beta).toHaveCSS("opacity", "0.5");
    await expect(rowBox(page, "alpha")).toHaveCSS("opacity", "1");
    await expect(beta.locator("xpath=ancestor::label[1]")).toHaveCSS(
      "opacity",
      "1",
    );
    await expect(beta.locator("xpath=ancestor::td[1]")).toHaveCSS(
      "opacity",
      "1",
    );
    await page.getByRole("button", { name: "Details for Beta" }).focus();
    await page.keyboard.press(shiftTabKey(browserName));
    await expect(beta).toBeFocused();
    await expect(beta).toHaveCSS("opacity", "1");
  });

  test("no rows on the page: the header box 0.5", async ({ page }) => {
    await page.goto("/select.html");
    await set(page, { rows: [] });
    await expect(rowBox(page, "Beta")).toHaveCount(0);
    await expect(pageBox(page)).toHaveCSS("opacity", "0.5");
  });

  test("r1 and r2 refused: the header box 0.5", async ({ page }) => {
    await page.goto("/select.html?refuse=r1,r2");
    await expect(pageBox(page)).toHaveCSS("opacity", "0.5");
  });
});

// @spec("SEL-04")
test("SEL-04, Shift and Space with focus on Select row alpha emits one range event", async ({
  page,
}) => {
  await page.goto("/select.html?still");
  await rowBox(page, "alpha").focus();
  await page.keyboard.press("Shift+Space");
  const { onselectrow, onselectpage } = await calls(page);
  expect({ onselectrow, onselectpage }).toEqual({
    onselectrow: [{ rowId: "r2", selected: true, range: true }],
    onselectpage: [],
  });
});

// The route docs/features.md gives Firefox users, where a Shift press on the label is no range (A11Y-39 below)
test("PRD-B13, Shift and a press on Select row alpha's box itself emits one range event", async ({
  page,
}) => {
  await page.goto("/select.html?still");
  await rowBox(page, "alpha").click({ modifiers: ["Shift"] });
  const { onselectrow, onselectpage } = await calls(page);
  expect({ onselectrow, onselectpage }).toEqual({
    onselectrow: [{ rowId: "r2", selected: true, range: true }],
    onselectpage: [],
  });
});

// @spec("A11Y-39")
test.describe("A11Y-39, a box's label is its target: a press on it is the box's, once", () => {
  test("a press on the label of Select row alpha emits one event", async ({
    page,
  }) => {
    await page.goto("/select.html?still");
    await pressLabel(page, rowBox(page, "alpha"));
    const { onselectrow, onselectpage } = await calls(page);
    expect({ onselectrow, onselectpage }).toEqual({
      onselectrow: [{ rowId: "r2", selected: true }],
      onselectpage: [],
    });
  });

  test("a press on the header box's label emits one event", async ({
    page,
  }) => {
    await page.goto("/select.html?still");
    await pressLabel(page, pageBox(page));
    const { onselectrow, onselectpage } = await calls(page);
    expect({ onselectrow, onselectpage }).toEqual({
      onselectrow: [],
      onselectpage: [true],
    });
  });

  // The stated limit: Firefox passes no press with a modifier from a label to its box, Chromium and WebKit do. A Shift
  // press on the box itself is a range in every engine (SEL-04)
  test("Shift and a press on the label of Select row alpha: one range event, none in Firefox", async ({
    page,
    browserName,
  }) => {
    await page.goto("/select.html?still");
    await pressLabel(page, rowBox(page, "alpha"), true);
    const { onselectrow, onselectpage } = await calls(page);
    expect({ onselectrow, onselectpage }).toEqual({
      onselectrow:
        browserName === "firefox"
          ? []
          : [{ rowId: "r2", selected: true, range: true }],
      onselectpage: [],
    });
  });
});

// The control columns come first: the first header cell holds the header box, then, with `details`, the details
// column's header cell, then the cells headed by `labels` in that order; each body row starts with its box and, with
// `details`, its details button (the order of the other cells is COL-09's)
async function expectControlsFirst(
  page: Page,
  labels: string[],
  details = false,
) {
  const headers = page.getByRole("columnheader");
  await expect(headers.first().getByRole("checkbox")).toHaveAccessibleName(
    "Select all rows on this page",
  );
  await expect(headers).toHaveText([
    "",
    ...(details ? ["Details"] : []),
    ...labels.map((l) => new RegExp(`^${l}`)),
  ]);
  for (const name of ["Beta", "alpha"]) {
    const cells = page
      .getByRole("row")
      .filter({ has: rowBox(page, name) })
      .getByRole("cell");
    await expect(cells.first().getByRole("checkbox")).toHaveCount(1);
    if (details)
      await expect(
        cells.nth(1).getByRole("button", {
          name: `Details for ${name}`,
          exact: true,
        }),
      ).toHaveCount(1);
  }
}

// @spec("SEL-09")
test.describe("SEL-09, the box column stays first", () => {
  test('press "Columns": the chooser holds no checkbox for the box column', async ({
    page,
  }) => {
    await page.goto("/select.html?nodetail");
    await columnsButton(page).click();
    const boxes = chooser(page).getByRole("checkbox");
    await expect(boxes).toHaveCount(3);
    for (const [index, label] of ["Name", "Code", "Date"].entries())
      await expect(boxes.nth(index)).toHaveAccessibleName(label);
  });

  test("drag Date's grip to the box column's header cell: no oncolumnstate call", async ({
    page,
  }) => {
    await page.goto("/select.html?nodetail");
    const drag = await beginDrag(page, gripOf(page, "Date"));
    await drag.moveTo(await centreOf(page.getByRole("columnheader").first()));
    await drag.release();
    await expectCalls(page, "oncolumnstate", []);
    await expectControlsFirst(page, ["Name", "Code", "Date"]);
  });

  test("the box column's header cell holds no grip", async ({ page }) => {
    await page.goto("/select.html?nodetail");
    await expect(
      gripOf(page, "Date"),
      "could not check: the columns have no grips",
    ).toHaveCount(1);
    const head = page.getByRole("columnheader").first();
    await expect(
      head.getByRole("checkbox"),
      "could not check: the first header cell is not the box column's",
    ).toHaveCount(1);
    await expect(head.locator("[data-sdt-grip]")).toHaveCount(0);
  });

  test("columnState.order ['date', 'name', 'code']: the box column first, then Date, Name, Code", async ({
    page,
  }) => {
    await page.goto("/select.html?nodetail");
    await set(page, {
      columnState: { hidden: [], order: ["date", "name", "code"] },
    });
    await expectControlsFirst(page, ["Date", "Name", "Code"]);
  });

  test('press "Move earlier Date" twice, the state following each: the box column still first', async ({
    page,
  }) => {
    await page.goto("/select.html?nodetail");
    await openBy(columnsButton(page));
    const earlier = chooser(page).getByRole("button", {
      name: "Move earlier Date",
      exact: true,
    });
    await earlier.click();
    await expectControlsFirst(page, ["Name", "Date", "Code"]);
    await earlier.click();
    await expectControlsFirst(page, ["Date", "Name", "Code"]);
    await expectCalls(page, "oncolumnstate", [
      { hidden: [], order: ["name", "date", "code"] },
      { hidden: [], order: ["date", "name", "code"] },
    ]);
  });
});

// The page with the columns resizable at the column statements' example widths; Name's separator proves it, so a
// missing one in a control column's header cell is not the separators missing everywhere
const WIDTHS = { name: 200, code: 120, date: 120 };
async function resizable(page: Page, query = "") {
  await page.goto(`/select.html${query}`);
  await set(page, { columnState: { hidden: [], widths: WIDTHS } });
  await expect(
    page.getByRole("separator", { name: "Name width", exact: true }),
    "could not check: the columns are not resizable",
  ).toHaveCount(1);
}
// An element's border-box width, polled until it is within 1 px of `wanted`: the widths land in an effect after `set`
const expectWidth = (target: Locator, wanted: number) =>
  expect
    .poll(async () => {
      const box = await target.boundingBox();
      return box === null ? null : Math.abs(box.width - wanted);
    })
    .toBeLessThanOrEqual(1);
const boxHead = (page: Page) =>
  page.getByRole("columnheader").filter({ has: pageBox(page) });
const detailsHead = (page: Page) =>
  page.getByRole("columnheader", { name: "Details", exact: true });
// The controls (`selector`, in the header and every body row) whose border box, with the focus ring around it (its
// width and offset, read from the control while a key press has put it in focus-visible), does not lie inside their
// cell's border box: how many it measured and the names of those, none expected, so a selector that matches nothing
// cannot pass. The details button keeps 3 px on each side in its 40 px cell, and an application's thicker outline is
// its own to fit
const spilled = async (page: Page, selector: string) => {
  // A key press first, so a control focused by script matches :focus-visible
  await page.keyboard.press("Shift");
  return page.getByRole("table").evaluate((table, sel) => {
    const out: string[] = [];
    const controls = table.querySelectorAll<HTMLElement>(sel);
    for (const control of controls) {
      // A box's label is the target measured; the ring is on the field inside it
      const focusable =
        control.querySelector<HTMLElement>("input, button") ?? control;
      focusable.focus({ preventScroll: true });
      const ring = getComputedStyle(focusable);
      if (!focusable.matches(":focus-visible") || ring.outlineStyle === "none")
        throw new Error("could not check: the control shows no focus ring");
      const reach =
        parseFloat(ring.outlineWidth) + parseFloat(ring.outlineOffset);
      focusable.blur();
      const c = control.getBoundingClientRect();
      const cell = control.closest("th, td")!.getBoundingClientRect();
      if (
        c.left - reach < cell.left - 0.5 ||
        c.right + reach > cell.right + 0.5 ||
        c.top - reach < cell.top - 0.5 ||
        c.bottom + reach > cell.bottom + 0.5
      )
        out.push(control.getAttribute("aria-label") ?? control.tagName);
    }
    return { measured: controls.length, spilled: out };
  }, selector);
};

// @spec("SEL-12")
test.describe("SEL-12, while resizable the box column is 40 px wide with no separator, and the table counts it", () => {
  test("selection, widths { name: 200, code: 120, date: 120 }: the box column's header cell 40 px, no separator in it, the table 480", async ({
    page,
  }) => {
    await resizable(page, "?nodetail");
    await expect(
      detailsHead(page),
      "could not check: a details column",
    ).toHaveCount(0);
    await expectWidth(boxHead(page), 40);
    await expect(boxHead(page).getByRole("separator")).toHaveCount(0);
    await expectWidth(page.getByRole("table"), 480);
  });

  test("every box, a focus outline of 2 px included, lies inside its cell", async ({
    page,
  }) => {
    await resizable(page, "?nodetail");
    await expectWidth(boxHead(page), 40);
    await expect
      .poll(() => spilled(page, 'input[type="checkbox"]'))
      .toEqual({
        measured: 3,
        spilled: [],
      });
  });
});

// @spec("CHILD-07")
test("CHILD-07, focus stays on a pressed details button", async ({ page }) => {
  await page.goto("/select.html");
  const button = page.getByRole("button", {
    name: "Details for Beta",
    exact: true,
  });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expectCalls(page, "onexpand", [["r1"]]);
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expectCalls(page, "onexpand", [["r1"], []]);
  await expect(button).toBeFocused();
});

const threeRows = [
  { id: "r1", name: "Beta", code: "C-1", date: "2026-01-01" },
  { id: "r2", name: "alpha", code: "C-2", date: "2026-01-02" },
  { id: "r3", name: "Gamma", code: "C-3", date: "2026-01-03" },
];
const [r1, r2, r3] = threeRows;
const r4 = { id: "r4", name: "delta", code: "C-4", date: "2026-01-04" };
// The position of Beta's row among the data rows, to prove the row really moved
const betaAt = (page: Page) =>
  page
    .getByRole("table")
    .locator("tbody tr.sdt-row")
    .evaluateAll((trs) =>
      trs.findIndex((tr) => tr.textContent?.includes("Beta")),
    );

// @spec("CHILD-13")
test.describe("CHILD-13, a closing detail row that holds focus hands it to its row's details button", () => {
  test('expanded [\'r1\']; focus the link "Open Beta"; expanded []: focus on "Details for Beta"', async ({
    page,
  }) => {
    await page.goto("/select.html");
    await set(page, { expanded: ["r1"] });
    const link = page.getByRole("link", { name: "Open Beta", exact: true });
    await link.focus();
    await expect(link).toBeFocused();
    await set(page, { expanded: [] });
    await expect(
      page.getByRole("button", { name: "Details for Beta", exact: true }),
    ).toBeFocused();
  });
  for (const [moved, before, after, at] of [
    ["moved later", [r1, r2], [r2, r1], 1],
    ["moved earlier", [r2, r3, r1], [r1, r2, r3], 0],
    ["moved, a row added", [r1, r2], [r2, r4, r1], 2],
  ] as const)
    test(`r1's link focused; rows and expanded [] at once, r1 ${moved}: focus on "Details for Beta"`, async ({
      page,
    }) => {
      await page.goto("/select.html");
      await set(page, { rows: before, expanded: ["r1"] });
      const link = page.getByRole("link", { name: "Open Beta", exact: true });
      await link.focus();
      await expect(link).toBeFocused();
      await set(page, { rows: after, expanded: [] });
      await expect
        .poll(
          () => betaAt(page),
          "could not check: Beta's row is not where the change puts it",
        )
        .toBe(at);
      await expect(
        page.getByRole("button", { name: "Details for Beta", exact: true }),
      ).toBeFocused();
    });
});

// @spec("A11Y-51")
test.describe("A11Y-51, focus on an element of a row that stays drawn stays there as the row moves", () => {
  for (const [name, find, expanded] of [
    [
      '"Details for Beta"',
      (page: Page) =>
        page.getByRole("button", { name: "Details for Beta", exact: true }),
      [],
    ],
    [
      'the box "Select row Beta"',
      (page: Page) =>
        page.getByRole("checkbox", { name: "Select row Beta", exact: true }),
      [],
    ],
    [
      '"Open Beta" in r1\'s open detail row',
      (page: Page) =>
        page.getByRole("link", { name: "Open Beta", exact: true }),
      ["r1"],
    ],
  ] as const)
    test(`focus ${name}; rows [r1, r2, r3] become [r2, r3, r1]: focus stays on it`, async ({
      page,
    }) => {
      await page.goto("/select.html");
      await set(page, { rows: threeRows, expanded: [...expanded] });
      const inside = find(page);
      await inside.focus();
      await expect(inside).toBeFocused();
      await set(page, { rows: [r2, r3, r1], expanded: [...expanded] });
      await expect
        .poll(() => betaAt(page), "could not check: Beta's row is not last")
        .toBe(2);
      await expect(inside).toBeFocused();
    });
});

// @spec("THEME-20")
test.describe("THEME-20, the stripe counts data rows only", () => {
  test("r1, r1's child row, r2, r3: the cells of r1 and r3 striped, the child row's the surface", async ({
    page,
  }) => {
    await page.goto("/select.html");
    await set(page, {
      rows: [
        { id: "r1", name: "Beta", code: "C-1", date: "2026-01-01" },
        { id: "r2", name: "alpha", code: "C-2", date: "2026-01-02" },
        { id: "r3", name: "Gamma", code: "C-3", date: "2026-01-03" },
      ],
      expanded: ["r1"],
    });
    const body = page.getByRole("table").locator("tbody tr");
    await expect(body).toHaveCount(4);
    // hover is on by default: the pointer rests outside the table
    await page.mouse.move(0, 0);
    // The page defines no token: the surface is Canvas, the stripe its fallback; a test that could not tell them
    // apart proves nothing
    const surface = await computed(page, "Canvas");
    const stripe = await computed(page, STRIPE);
    expect(surface, "the surface and the stripe differ").not.toBe(stripe);
    // Each body row's cells, top to bottom: a data row's box, details and three data cells; the child row's one cell
    await expect
      .poll(() =>
        body.evaluateAll((trs: HTMLTableRowElement[]) =>
          trs.map((tr) =>
            [...tr.cells].map((td) => getComputedStyle(td).backgroundColor),
          ),
        ),
      )
      .toEqual([
        Array<string>(5).fill(stripe),
        [surface],
        Array<string>(5).fill(surface),
        Array<string>(5).fill(stripe),
      ]);
  });
});

// Without resizable columns (auto layout), a control column is as wide as its content: each cell of row r1's box
// and details columns, and the width it would have at its content's width (its control's, the box's at least the
// label's 24 px, plus its paddings and borders)
async function controlFit(page: Page) {
  return page.evaluate(() => {
    const first = document.querySelector(".sdt tbody tr");
    return [...(first?.querySelectorAll(":scope > .sdt-control") ?? [])].map(
      (cell) => {
        const style = getComputedStyle(cell);
        const sides = [
          style.paddingLeft,
          style.paddingRight,
          style.borderLeftWidth,
          style.borderRightWidth,
        ].reduce((sum, value) => sum + parseFloat(value), 0);
        // The details button's width; the box's label fills its cell, so its content is the box's margin box or the
        // label's 24 px minimum, whichever is wider
        const control = cell.querySelector("button, input");
        const box = control?.getBoundingClientRect().width;
        const margins = control
          ? parseFloat(getComputedStyle(control).marginLeft) +
            parseFloat(getComputedStyle(control).marginRight)
          : 0;
        const content =
          box === undefined
            ? undefined
            : control?.matches("input")
              ? Math.max(24, box + margins)
              : box + margins;
        return {
          cell: cell.getBoundingClientRect().width,
          fit: content === undefined ? Number.NaN : content + sides,
        };
      },
    );
  });
}

/** The selection page at `view` (`?nodetail`: the box column alone) and its first row's control cells' fit. */
async function fitAt(
  browser: Browser,
  view: { width: number; height: number; scale: number },
  query: string,
) {
  const context = await browser.newContext({
    viewport: { width: view.width, height: view.height },
    deviceScaleFactor: view.scale,
  });
  const page = await context.newPage();
  await page.goto(`/select.html${query}`);
  await expect(rowBox(page, "Beta")).toBeVisible();
  const cells = await controlFit(page);
  expect(cells, "could not check: not the control cells expected").toHaveLength(
    query ? 1 : 2,
  );
  return { context, page, cells };
}

/** The cell fits its content within 1 px; at 1280 px it is also the spec's figure. */
function expectFit(
  { cell, fit }: { cell: number; fit: number },
  width: number,
  figure: number,
) {
  expect(Math.abs(cell - fit), `${cell} px for ${fit} px`).toBeLessThanOrEqual(
    1,
  );
  if (width === 1280)
    expect(Math.abs(cell - figure), `${cell} px`).toBeLessThanOrEqual(1);
}

// At 1280 px, where the table has free width, and in the 320 view
for (const view of [
  { width: 1280, height: 800, scale: 1 },
  { width: 320, height: 256, scale: 4 },
]) {
  // @spec("SEL-14")
  // With both control columns and with the box column alone (`?nodetail`): the box cell fits its content, 44 px at
  // 1280 px (the spec's figure), every box's label lies inside its cell with room for the focus ring, and each
  // label keeps its 24 by 24 px target
  for (const query of ["", "?nodetail"])
    test(`SEL-14, without resizable columns the box column is as wide as its content, at ${view.width} px${query}`, async ({
      browser,
    }) => {
      const { context, page, cells } = await fitAt(browser, view, query);
      expectFit(cells[0], view.width, 44);
      await expect
        .poll(() => spilled(page, ".sdt-box"))
        .toEqual({
          measured: 3,
          spilled: [],
        });
      const small = await page.evaluate(
        () =>
          [...document.querySelectorAll(".sdt-box")].filter((label) => {
            const box = label.getBoundingClientRect();
            return box.width < 24 || box.height < 24;
          }).length,
      );
      expect(small).toBe(0);
      await context.close();
    });

  // @spec("CHILD-20")
  // The details cell fits its content, 54 px at 1280 px (the spec's figure), and every details button lies inside its
  // cell with room for the focus ring
  test(`CHILD-20, without resizable columns the details column is as wide as its content, at ${view.width} px`, async ({
    browser,
  }) => {
    const { context, page, cells } = await fitAt(browser, view, "");
    expectFit(cells[1], view.width, 54);
    await expect
      .poll(() => spilled(page, ".sdt-control > button"))
      .toEqual({
        measured: 2,
        spilled: [],
      });
    await context.close();
  });
}

// A spanning cell wider than the data columns gives its excess to them, not to the control columns: in the 320 view,
// Beta's detail row open and its paragraph holding one unbreakable word wider than the page, each control cell still
// fits its content
test("SEL-14 and CHILD-20, an open detail row wider than the table leaves the control columns at their content", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 256 },
    deviceScaleFactor: 4,
  });
  const page = await context.newPage();
  await page.goto("/select.html");
  await page.getByRole("button", { name: "Details for Beta" }).click();
  const paragraph = page.getByText("More about Beta");
  await expect(paragraph).toBeVisible();
  await paragraph.evaluate((element) => {
    element.textContent = "W".repeat(120);
  });
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            document.querySelector(".sdt table")!.getBoundingClientRect().width,
        ),
      "could not check: the detail row is not wider than the page",
    )
    .toBeGreaterThan(320);
  const cells = await controlFit(page);
  expect(cells).toHaveLength(2);
  for (const { cell, fit } of cells)
    expect(
      Math.abs(cell - fit),
      `${cell} px for ${fit} px`,
    ).toBeLessThanOrEqual(1);
  await context.close();
});

// The upgrade note's rule gives the control columns a width again: `td.sdt-control, th.sdt-control { inline-size:
// 4rem }` makes both 64 px. It is appended to the site's own stylesheet, which this page loads before the package's,
// so it wins by its class and element over the package's one class, not by its place
test("SEL-14 and CHILD-20, an application rule of a class and an element sets the control columns' width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route("**/assets/app-*.css", async (route) => {
    const answer = await route.fetch();
    await route.fulfill({
      response: answer,
      body: `${await answer.text()}\ntd.sdt-control, th.sdt-control { inline-size: 4rem }`,
    });
  });
  await page.goto("/select.html");
  await expect(rowBox(page, "Beta")).toBeVisible();
  const widths = await page.evaluate(() =>
    [
      ...document.querySelectorAll(".sdt tbody tr:first-child > .sdt-control"),
    ].map((cell) => cell.getBoundingClientRect().width),
  );
  expect(widths).toHaveLength(2);
  for (const width of widths)
    expect(Math.abs(width - 64)).toBeLessThanOrEqual(1);
});

// The same rule while the columns are resizable: the component pins both control columns' header cells to its own 40 px,
// which wins over the application's rule (the styling guide says so)
test("PRD-K3, an application rule on sdt-control's width does not move the control columns while the columns are resizable", async ({
  page,
}) => {
  await page.route("**/assets/app-*.css", async (route) => {
    const answer = await route.fetch();
    await route.fulfill({
      response: answer,
      body: `${await answer.text()}\ntd.sdt-control, th.sdt-control { inline-size: 4rem }`,
    });
  });
  await resizable(page);
  await expectWidth(boxHead(page), 40);
  await expectWidth(detailsHead(page), 40);
});

// @spec("CHILD-08")
test.describe("CHILD-08, the details column stays directly after the box column", () => {
  test('press "Columns": the chooser holds no checkbox for the details column', async ({
    page,
  }) => {
    await page.goto("/select.html");
    await columnsButton(page).click();
    const boxes = chooser(page).getByRole("checkbox");
    await expect(boxes).toHaveCount(3);
    for (const [index, label] of ["Name", "Code", "Date"].entries())
      await expect(boxes.nth(index)).toHaveAccessibleName(label);
  });

  test("the details column's header cell holds no grip", async ({ page }) => {
    await page.goto("/select.html");
    await expect(
      gripOf(page, "Date"),
      "could not check: the columns have no grips",
    ).toHaveCount(1);
    await expect(
      detailsHead(page),
      "could not check: no details column's header cell",
    ).toHaveCount(1);
    await expect(detailsHead(page).locator("[data-sdt-grip]")).toHaveCount(0);
  });

  test("columnState.order ['date', 'name', 'code']: the details column, then Date, Name, Code", async ({
    page,
  }) => {
    await page.goto("/select.html");
    await set(page, {
      columnState: { hidden: [], order: ["date", "name", "code"] },
    });
    await expectControlsFirst(page, ["Date", "Name", "Code"], true);
  });

  test("drag Date's grip to the details column's header cell: no oncolumnstate call", async ({
    page,
  }) => {
    await page.goto("/select.html");
    const drag = await beginDrag(page, gripOf(page, "Date"));
    await drag.moveTo(await centreOf(detailsHead(page)));
    await drag.release();
    await expectCalls(page, "oncolumnstate", []);
    await expectControlsFirst(page, ["Name", "Code", "Date"], true);
  });

  test('press "Move earlier Date" twice, the state following each: the details column still directly before Date', async ({
    page,
  }) => {
    await page.goto("/select.html");
    await openBy(columnsButton(page));
    const earlier = chooser(page).getByRole("button", {
      name: "Move earlier Date",
      exact: true,
    });
    await earlier.click();
    await expectControlsFirst(page, ["Name", "Date", "Code"], true);
    await earlier.click();
    await expectControlsFirst(page, ["Date", "Name", "Code"], true);
    await expectCalls(page, "oncolumnstate", [
      { hidden: [], order: ["name", "date", "code"] },
      { hidden: [], order: ["date", "name", "code"] },
    ]);
  });
});

// @spec("CHILD-12")
test.describe("CHILD-12, while resizable the details column is 40 px wide with no separator, and the table counts it", () => {
  test("detail, selection, widths { name: 200, code: 120, date: 120 }: the details column's header cell 40 px, no separator in it, the table 520", async ({
    page,
  }) => {
    await resizable(page);
    await expectWidth(detailsHead(page), 40);
    await expect(detailsHead(page).getByRole("separator")).toHaveCount(0);
    await expectWidth(boxHead(page), 40);
    await expectWidth(page.getByRole("table"), 520);
  });

  test("every details button and every box, a focus outline of 2 px included, lies inside its cell; each button at least 24 by 24 px", async ({
    page,
  }) => {
    await resizable(page);
    await expectWidth(detailsHead(page), 40);
    const buttons = page.getByRole("button", { name: /^Details for / });
    await expect(buttons).toHaveCount(2);
    await expect
      .poll(() => spilled(page, "button[aria-expanded]"))
      .toEqual({
        measured: 2,
        spilled: [],
      });
    await expect
      .poll(() => spilled(page, 'input[type="checkbox"]'))
      .toEqual({
        measured: 3,
        spilled: [],
      });
    for (const button of await buttons.all()) {
      const box = await button.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(24);
      expect(box?.height).toBeGreaterThanOrEqual(24);
    }
  });
});

// @spec("CHILD-12")
test("CHILD-12, a table in a detail row of a resizable table keeps the padding of its own box cells", async ({
  page,
}) => {
  const cells = page
    .getByRole("table", { name: "Parts" })
    .locator(".sdt-control");
  const padding = () =>
    cells.evaluateAll((all) =>
      all.map((cell) => getComputedStyle(cell).paddingInline),
    );
  await page.goto("/select.html?nested");
  await set(page, { expanded: ["r1"] });
  await expect(cells).toHaveCount(2);
  const own = await padding();
  expect(own).not.toContain("0px");
  await set(page, { columnState: { hidden: [], widths: WIDTHS } });
  await expectWidth(detailsHead(page), 40);
  await expect.poll(padding).toEqual(own);
});

// @spec("CHILD-16")
test("CHILD-16, Tab reaches a row's box, details button and cell controls, then its open detail row's, before the next row", async ({
  page,
  browserName,
}) => {
  await page.goto("/select.html");
  await set(page, { expanded: ["r1"] });
  await expect(
    page.getByRole("link", { name: "Open Beta", exact: true }),
    "could not check: Beta's detail row is not open",
  ).toBeVisible();
  await pageBox(page).focus();
  // The name of each control focus lands on: its aria-label, else its text
  const reached: string[] = [];
  for (let press = 0; press < 7; press += 1) {
    await pressTab(page, tabKey(browserName), `stop ${press + 1}`);
    reached.push(
      await page.evaluate(() => {
        const active = document.activeElement;
        return (
          active?.getAttribute("aria-label") ??
          active?.textContent?.trim() ??
          ""
        );
      }),
    );
  }
  expect(reached).toEqual([
    "Select row Beta",
    "Details for Beta",
    "Go Beta",
    "Open Beta",
    "Select row alpha",
    "Details for alpha",
    "Go alpha",
  ]);
});

const detailsButton = (page: Page, name: string) =>
  page.getByRole("button", { name: `Details for ${name}`, exact: true });
// The turn of a details button's icon, its `svg`, from the computed `transform`: "quarter" for a quarter turn
// clockwise (a and d within 1e-6 of 0, b of 1, c of -1), "none", or the value as computed
const turnOf = async (button: Locator) => {
  const icon = button.locator("svg");
  await expect(icon).toHaveCount(1);
  return icon.evaluate((svg) => {
    const value = getComputedStyle(svg).transform;
    if (value === "none") return value;
    const { a, b, c, d } = new DOMMatrixReadOnly(value);
    const near = (x: number, y: number) => Math.abs(x - y) <= 1e-6;
    return near(a, 0) && near(b, 1) && near(c, -1) && near(d, 0)
      ? "quarter"
      : value;
  });
};

// @spec("CHILD-18")
test("CHILD-18, a details button's icon is a quarter turn clockwise exactly while it is expanded, at once", async ({
  page,
}) => {
  await page.goto("/select.html");
  const beta = detailsButton(page, "Beta");
  const alpha = detailsButton(page, "alpha");
  const turns = async () => [await turnOf(beta), await turnOf(alpha)];
  await expect(beta).toHaveAttribute("aria-expanded", "false");
  await expect(readOnce(turns)).resolves.toEqual(["none", "none"]);
  // Each read is the first after the new aria-expanded: an animated turn would not be there yet
  await beta.click();
  await expect(beta).toHaveAttribute("aria-expanded", "true");
  await expect(readOnce(turns)).resolves.toEqual(["quarter", "none"]);
  await beta.click();
  await expect(beta).toHaveAttribute("aria-expanded", "false");
  await expect(readOnce(turns)).resolves.toEqual(["none", "none"]);
});

// The stated limit that the icon is not mirrored under `dir="rtl"`, as DataTables' is not: the same quarter turn
// clockwise while expanded, none otherwise
test("the details icon keeps its quarter turn clockwise under dir=rtl", async ({
  page,
}) => {
  await page.goto("/select.html");
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  const beta = detailsButton(page, "Beta");
  await expect(beta).toHaveAttribute("aria-expanded", "false");
  await expect(readOnce(() => turnOf(beta))).resolves.toBe("none");
  await beta.click();
  await expect(beta).toHaveAttribute("aria-expanded", "true");
  await expect(readOnce(() => turnOf(beta))).resolves.toBe("quarter");
});

// The block-end border of each of the cells: width, style and colour as computed
const bordersBelow = (cells: Locator) =>
  cells.evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      return `${style.borderBottomWidth} ${style.borderBottomStyle} ${style.borderBottomColor}`;
    }),
  );

// @spec("CHILD-19")
test.describe("CHILD-19, an open detail row is divided as a body row is", () => {
  const dataRow = (page: Page, name: string) =>
    page.getByRole("row").filter({ has: detailsButton(page, name) });
  const detailRow = (page: Page, name: string) =>
    page.getByRole("row").filter({ hasText: `More about ${name}` });
  const cases: {
    expanded: string[];
    rows: [row: string, detail: boolean, border: "divider" | "rule"][];
  }[] = [
    {
      expanded: ["r1"],
      rows: [
        ["Beta", false, "divider"],
        ["Beta", true, "divider"],
        ["alpha", false, "rule"],
      ],
    },
    {
      expanded: ["r2"],
      rows: [
        ["alpha", false, "divider"],
        ["alpha", true, "rule"],
      ],
    },
  ];
  for (const { expanded, rows } of cases)
    test(`expanded ${JSON.stringify(expanded)}`, async ({ page }) => {
      await page.goto("/select.html");
      await set(page, { expanded });
      const lines = {
        divider: `1px solid ${await computed(page, "color-mix(in srgb, CanvasText 15%, Canvas)")}`,
        rule: `1px solid ${await computed(page, "color-mix(in srgb, CanvasText 30%, Canvas)")}`,
      };
      // The two lines differ, so each row can fail
      expect(lines.divider).not.toBe(lines.rule);
      for (const [name, detail, border] of rows) {
        const row = detail ? detailRow(page, name) : dataRow(page, name);
        await expect(row).toHaveCount(1);
        const cells = row.getByRole("cell");
        // A data row's box, details and three data cells; a detail row's one cell
        await expect(cells).toHaveCount(detail ? 1 : 5);
        await expect
          .poll(
            () => bordersBelow(cells),
            `${detail ? "the detail row of " : ""}${name}`,
          )
          .toEqual(Array<string>(detail ? 1 : 5).fill(lines[border]));
      }
    });
});

// @spec("SEL-18")
test.describe("SEL-18, Enter on a selection box does not submit the form the table sits in", () => {
  for (const [box, name] of [
    ["the header box", "Select all rows on this page"],
    ["a row's box", "Select row Beta"],
  ])
    test(box, async ({ page }) => {
      await page.goto("/select.html?form");
      const target = page.getByRole("checkbox", { name, exact: true });
      await target.focus();
      await target.press("Enter");
      const after = await calls(page);
      expect(after.submits).toBe(0);
      // Enter presses no box: nothing is selected
      expect([after.onselectrow, after.onselectpage]).toEqual([[], []]);
      await expect(target).not.toBeChecked();
      // The engine submits this form on Enter in the application's own field: the row's proof that it submits at all
      await page.getByLabel("Note").press("Enter");
      await expect.poll(async () => (await calls(page)).submits).toBe(1);
      await expect(
        readOnce(async () => (await calls(page)).submits),
      ).resolves.toBe(1);
    });
});

// @spec("PAGE-44")
test("PAGE-44, Enter on the page-size select does not submit the form it sits in", async ({
  page,
}) => {
  await page.goto("/select.html?form");
  const select = page.getByRole("combobox", { name: "rows per page" });
  await select.focus();
  await select.press("Enter");
  const after = await calls(page);
  expect(after.submits).toBe(0);
  expect(after.onsize).toEqual([]);
  await expect(select).toHaveValue("10");
  // Firefox does not submit on Enter in a select, so only Chromium and WebKit can fail the count above
  await page.getByLabel("Note").press("Enter");
  await expect.poll(async () => (await calls(page)).submits).toBe(1);
  await expect(readOnce(async () => (await calls(page)).submits)).resolves.toBe(
    1,
  );
});
