// Keyboard focus does not fall to the page body when the control that holds it goes or moves without a press on it:
// a row's box as the row leaves a list of selected rows (site/select.html?chosen: the row now in its place takes focus),
// a filter's badge and "Clear column filters" as the application takes the filters away (site/filter-dialog.html: the
// table does), and a sort button or an open filter dialog as the application gives the columns another order
// (site/columns.html, site/filter-dialog.html); and a control its cell disables (site/sticky.html?act).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { set, type ColumnsWindow } from "./columns-page.ts";
import { settled, tabKey } from "./reads.ts";

const ITEMS = ["Beta", "alpha", "Gamma", "Delta"].map((name, index) => ({
  id: `r${index + 1}`,
  name,
  code: `C-${index + 1}`,
  date: "2026-01-01",
}));
const rowNamed = (page: Page, name: string) =>
  page.locator("tr.sdt-row", { has: rowBox(page, name) });
const outline = (locator: Locator) =>
  locator.evaluate((element) => getComputedStyle(element).outlineStyle);
const rowBox = (page: Page, name: string) =>
  page.getByRole("checkbox", { name: `Select row ${name}`, exact: true });

// The list of the chosen rows: these rows, all selected
async function openChosen(page: Page, rows: typeof ITEMS, more = "") {
  await page.goto(`/select.html?chosen${more}`);
  await set(page, { rows, selected: rows.map((row) => row.id) });
  await expect(
    page.getByRole("checkbox", { name: /^Select row / }),
  ).toHaveCount(rows.length);
}

test.describe("a box unticked in a list of selected rows: the row in its place takes focus, else the row before", () => {
  for (const [place, from, to] of [
    ["the first row", "Beta", "alpha"],
    ["a middle row", "alpha", "Gamma"],
    ["the last row", "Delta", "Gamma"],
  ] as const)
    test(place, async ({ page, browserName }) => {
      await openChosen(page, ITEMS);
      await rowBox(page, from).focus();
      await page.keyboard.press("Space");
      await expect(rowBox(page, from)).toHaveCount(0);
      const row = rowNamed(page, to);
      await expect(row).toBeFocused();
      // Its ring shows, and a key does nothing in it
      await expect.poll(() => outline(row)).toBe("solid");
      await page.keyboard.press("Space");
      await page.keyboard.press("Enter");
      await expect(rowBox(page, to)).toBeChecked();
      // The next Tab reaches its own box, and the row is no Tab stop
      await page.keyboard.press(tabKey(browserName));
      await expect(rowBox(page, to)).toBeFocused();
      await expect(row).not.toHaveAttribute("tabindex");
    });

  test("with a mouse: the row in its place takes focus without a ring", async ({
    page,
  }) => {
    await openChosen(page, ITEMS);
    await rowBox(page, "alpha").click();
    await expect(rowBox(page, "alpha")).toHaveCount(0);
    await settled(page);
    await expect(page.locator("tr.sdt-row:focus-visible")).toHaveCount(0);
  });

  test("the only row: the table takes focus and keeps no Tab stop", async ({
    page,
    browserName,
  }) => {
    await openChosen(page, ITEMS.slice(0, 1));
    await rowBox(page, "Beta").focus();
    await page.keyboard.press("Space");
    await expect(rowBox(page, "Beta")).toHaveCount(0);
    const table = page.getByRole("table");
    await expect(table).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(table).not.toBeFocused();
    await expect(table).not.toHaveAttribute("tabindex");
  });
});

test.describe("the application takes away the filters while their control has focus: the table takes focus", () => {
  const filters = {
    name: { kind: "text", text: "Item" },
    status: { kind: "categorical", selected: ["active"] },
  };
  for (const [title, control, after] of [
    [
      "a badge, while another filter stays",
      "Clear filter Name: contains “Item”",
      { status: filters.status },
    ],
    ["Clear column filters, as every filter goes", "Clear column filters", {}],
  ] as const)
    test(title, async ({ page }) => {
      await page.goto("/filter-dialog.html");
      await set(page, { filters });
      const button = page.getByRole("button", { name: control, exact: true });
      await button.focus();
      await expect(button).toBeFocused();
      await set(page, { filters: after });
      await expect(
        page.getByRole("button", { name: /^Clear filter Name/ }),
      ).toHaveCount(0);
      await expect(page.getByRole("table")).toBeFocused();
    });
});

const openByKey = async (page: Page, column: string) => {
  await page
    .getByRole("button", { name: `Filter ${column}`, exact: true })
    .focus();
  await page.keyboard.press("Enter");
};
test("an open filter dialog closes as the application gives the columns another order: the table takes focus, and the next press opens it with focus in its field", async ({
  page,
}) => {
  await page.goto("/filter-dialog.html");
  await openByKey(page, "Name");
  const field = page.getByLabel("Filter Name text");
  await expect(field).toBeFocused();
  await set(page, { order: ["status", "kind", "code", "name"] });
  await expect(page.getByRole("columnheader").nth(3)).toHaveAccessibleName(
    "Name",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("table")).toBeFocused();
  // Escape is not the closed dialog's: an application's own modal around the table hears it
  const button = page.getByRole("button", { name: "Filter Name" });
  await button.focus();
  // The listener is there before the press: an evaluation still on its way would miss it
  const heard = await page.evaluateHandle(() => {
    const keys: unknown[] = [];
    document.addEventListener("keydown", ({ key, defaultPrevented }) =>
      keys.push([key, defaultPrevented]),
    );
    return keys;
  });
  await page.keyboard.press("Escape");
  await expect
    .poll(() => heard.evaluate((keys) => keys))
    .toEqual([["Escape", false]]);
  await openByKey(page, "Name");
  await expect(field).toBeFocused();
});

// What scrolls the rows: the page, or the region of 400 px
const LAYOUTS = [
  ["", false],
  ["?stickyHeader", false],
  ["?stickyHeader=region", true],
] as const;
for (const [query, inRegion] of LAYOUTS)
  test(`a row goes with a new answer after the user has scrolled away from its focused box (${query || "no sticky header"}): nothing scrolls back`, async ({
    page,
  }) => {
    const rows = Array.from({ length: 80 }, (_, n) => ({
      ...ITEMS[0],
      id: `r${n}`,
      name: `Item ${n}`,
    }));
    await page.goto(`/select.html${query}`);
    await set(page, { rows });
    if (inRegion)
      await page
        .locator(".sdt")
        .evaluate((root: HTMLElement) =>
          root.style.setProperty("max-height", "400px"),
        );
    await page.keyboard.press("Shift");
    await rowBox(page, "Item 3").focus();
    await settled(page);
    const scroller = inRegion
      ? page.getByRole("region", { name: "Items table" })
      : page.locator("html");
    const at = () => scroller.evaluate((element) => element.scrollTop);
    await scroller.evaluate((element) =>
      element.scrollTo({ top: 1200, behavior: "instant" }),
    );
    await expect.poll(at).toBe(1200);
    await set(page, { rows: rows.filter(({ id }) => id !== "r3") });
    await expect(rowNamed(page, "Item 4")).toBeFocused();
    await settled(page);
    await settled(page);
    // One row less above: the browser may keep the rows in view in their place
    await expect.poll(at).toBeGreaterThan(1100);
  });

for (const query of ["", "?stickyHeader"])
  test(`a sort button above the view has focus as the columns are reordered (${query || "no sticky header"}): the table takes focus, and the page stays where the user scrolled`, async ({
    page,
  }) => {
    await page.goto(`/columns.html${query}`);
    await page.getByRole("button", { name: "Name", exact: true }).focus();
    // The focus scroll of this focus comes a frame later
    await settled(page);
    await page.evaluate(() => {
      document.body.style.setProperty("padding-bottom", "3000px");
      window.scrollTo({ top: 1500, behavior: "instant" });
    });
    await set(page, {
      columnState: { hidden: [], order: ["code", "date", "name"] },
    });
    await expect(page.getByRole("table")).toBeFocused();
    await settled(page);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(1500);
  });

test("the application moves the whole table while a filter dialog is open: new rows open nothing, and the next press opens it with focus in its field", async ({
  page,
}) => {
  await page.goto("/filter-dialog.html");
  await openByKey(page, "Name");
  const field = page.getByLabel("Filter Name text");
  await expect(field).toBeFocused();
  await page.locator(".sdt").evaluate((root) => {
    const button = document.createElement("button");
    button.textContent = "Outside";
    root.after(button);
    root.parentElement?.append(root);
    button.focus();
  });
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(0);
  await set(page, { count: 5 });
  await expect(page.getByText("Item 5")).toBeVisible();
  await settled(page);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Outside" })).toBeFocused();
  await openByKey(page, "Name");
  await expect(field).toBeFocused();
});

test("the ring of the row that takes focus is drawn by its sticky cells too, which paint over the row's", async ({
  page,
}) => {
  await openChosen(page, ITEMS, "&stickyCols");
  await rowBox(page, "alpha").focus();
  await page.keyboard.press("Space");
  const row = rowNamed(page, "Gamma");
  await expect(row).toBeFocused();
  const cells = row.locator(".sdt-sticky");
  // The box, the details button and Name
  await expect(cells).toHaveCount(3);
  await expect.poll(() => outline(cells.first())).toBe("solid");
  await expect.poll(() => outline(cells.last())).toBe("solid");
});

test("the row that took focus moves with a new answer: it keeps focus and stays no Tab stop", async ({
  page,
  browserName,
}) => {
  await openChosen(page, ITEMS);
  await rowBox(page, "Beta").focus();
  await page.keyboard.press("Space");
  const row = rowNamed(page, "alpha");
  await expect(row).toBeFocused();
  await set(page, { rows: [...ITEMS].reverse() });
  await expect(page.locator("tr.sdt-row").last()).toContainText("alpha");
  await expect(row).toBeFocused();
  await page.keyboard.press(tabKey(browserName));
  await expect(rowBox(page, "alpha")).toBeFocused();
  await expect(row).not.toHaveAttribute("tabindex");
});

test("a pressed control turns disabled as its row moves: its own row takes focus, wherever it goes, and nothing scrolls", async ({
  page,
}) => {
  await openChosen(page, ITEMS);
  const box = rowBox(page, "Beta");
  await box.focus();
  await box.evaluate((control: HTMLInputElement, rows) => {
    control.disabled = true;
    (window as unknown as ColumnsWindow).__table.set({ rows });
  }, ITEMS.toReversed());
  await expect(page.locator("tr.sdt-row").last()).toContainText("Beta");
  await expect(rowNamed(page, "Beta")).toBeFocused();
});

test("a column dragged by its grip with a mouse: nothing in the table takes focus or shows a ring", async ({
  page,
}) => {
  await page.goto("/columns.html");
  const grip = page.locator('th[data-sdt-column="name"] .sdt-grip');
  const from = await grip.boundingBox();
  const to = await page.locator('th[data-sdt-column="date"]').boundingBox();
  if (!from || !to) throw new Error("no grip or no column");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 6,
  });
  await page.mouse.up();
  await expect(page.getByRole("columnheader").nth(2)).toHaveAccessibleName(
    "Name",
  );
  await settled(page);
  await expect(page.locator(":focus")).toHaveCount(0);
  await expect(page.locator(".sdt-table-ring")).toHaveCount(0);
});

test.describe("a control in a row that loses focus with the rows unchanged", () => {
  test("disabled while its request runs, then a press on the page's text: nothing takes focus as its row goes, and the text stays selected", async ({
    page,
  }) => {
    await page.goto("/sticky.html?act&slow&rows=20");
    const button = page.getByRole("button", { name: "Delete Row 005" });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toBeDisabled();
    await page
      .getByRole("heading", { name: "Sticky header" })
      .click({ clickCount: 3 });
    const selected = () => page.evaluate(() => String(getSelection()).trim());
    await expect.poll(selected).toBe("Sticky header");
    await expect(button).toHaveCount(0);
    await settled(page);
    await expect(page.locator(":focus")).toHaveCount(0);
    await expect.poll(selected).toBe("Sticky header");
  });

  test("a press elsewhere on the page while the request runs keeps its place", async ({
    page,
  }) => {
    await page.goto("/sticky.html?act&rows=20");
    await page.getByRole("button", { name: "Delete Row 005" }).focus();
    await page.keyboard.press("Enter");
    const before = page.getByRole("button", { name: "Before the table" });
    await before.focus();
    await expect(
      page.getByRole("button", { name: "Delete Row 005" }),
    ).toHaveCount(0);
    await settled(page);
    await expect(before).toBeFocused();
  });

  test('"Delete" fails and is enabled again: rows that change later take no focus', async ({
    page,
  }) => {
    await page.goto("/sticky.html?act=fail&rows=20");
    const button = page.getByRole("button", { name: "Delete Row 005" });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toBeDisabled();
    await expect(button).toBeEnabled();
    await page.evaluate(() =>
      (window as unknown as ColumnsWindow).__table.set({ firstName: "First" }),
    );
    await settled(page);
    await expect(page.locator("tbody :focus")).toHaveCount(0);
  });

  test("a control left by a press on the page's text does not get focus back as rows change", async ({
    page,
  }) => {
    await page.goto("/sticky.html?act&rows=20");
    await page.getByRole("button", { name: "Delete Row 005" }).focus();
    await page.getByRole("heading", { name: "Sticky header" }).click();
    await page.evaluate(() =>
      (window as unknown as ColumnsWindow).__table.set({ otherIds: true }),
    );
    await settled(page);
    await expect(page.locator("tbody :focus")).toHaveCount(0);
  });
});

test("a text typed in a filter dialog and not applied yet is not applied once the dialog has closed with its moved column", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/filter-dialog.html?answer");
  await openByKey(page, "Name");
  const field = page.getByLabel("Filter Name text");
  await expect(field).toBeFocused();
  await page.keyboard.type("Item");
  await set(page, { order: ["status", "kind", "code", "name"] });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.clock.runFor(2000);
  const { onfilters } = await page.evaluate(
    () => (window as unknown as ColumnsWindow).__calls,
  );
  expect(onfilters).toEqual([]);
  // Opened again, it applies as ever
  await openByKey(page, "Name");
  await expect(field).toHaveValue("");
  await field.fill("Item 1");
  await page.clock.runFor(2000);
  await expect(
    page.getByRole("button", { name: /^Clear filter Name/ }),
  ).toBeVisible();
});

test("a filter dialog opened again right after its column moved starts anew: no text and no choice left over", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/filter-dialog.html");
  await openByKey(page, "Name");
  const field = page.getByLabel("Filter Name text");
  await expect(field).toBeFocused();
  await page.keyboard.type("Item");
  await set(page, { order: ["status", "kind", "code", "name"] });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await openByKey(page, "Name");
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
  await page.clock.runFor(2000);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The page takes over no selection, so a tick waits until its dialog closes
  await openByKey(page, "Status");
  await page.getByRole("checkbox", { name: "Active", exact: true }).click();
  await set(page, { order: ["kind", "code", "name", "status"] });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await openByKey(page, "Status");
  await page.getByRole("checkbox", { name: "Inactive" }).click();
  const status = (selected: string[]) => ({
    status: { kind: "categorical", selected },
  });
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as ColumnsWindow).__calls.onfilters,
      ),
    )
    .toEqual([status(["active"]), status(["inactive"])]);
});
