// The views statements of spec/table.md section 16 on the full page (spec/site.md FULL-01): every feature on, 30 rows,
// no dialog open unless a test opens one. This part: the pointer targets' size (A11Y-39), the focus indicator of every
// control (A11Y-45) and the clipping check in the zoom, 320 and spacing views, loading too (A11Y-40, A11Y-41, A11Y-42,
// A11Y-49); the same in the compact view of section 18 (THEME-22, THEME-42, THEME-43). Right to left is rtl.spec.ts's.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { clipping, type Clipping } from "./clipping.ts";
import { more, pressMore } from "./columns-page.ts";
import { readOnce } from "./exempt.ts";
import { expectSpacing } from "./spacing.ts";
import { pressLabel, settled, tabKey } from "./reads.ts";
import { walk, type Each } from "./tab-walk.ts";
import { compact, compactOn, SETS } from "./view-checks.ts";
import { openPaused } from "./forced.ts";

const DEFAULT = { viewport: { width: 1280, height: 800 } };
const NARROW = { viewport: { width: 320, height: 256 }, deviceScaleFactor: 4 };

// What the component renders a pointer can hit: its buttons, links, fields, boxes, separators and grips. The full
// page's own snippets hold no control, so everything in the root is the component's
const TARGETS = 'button, a[href], input, select, [role="separator"], .sdt-grip';

// The dialogs: the text filter's, the categorical filter's and the column chooser
const DIALOGS = ["Filter Name", "Filter Code", "Columns"] as const;

async function start(page: Page, query = ""): Promise<void> {
  await page.goto(`/full.html${query}`);
  await expect(page.locator("table tbody tr")).toHaveCount(30);
}

const trigger = (page: Page, name: (typeof DIALOGS)[number]) =>
  page.getByRole("button", { name, exact: true });

// Opens the dialog by its trigger and waits until focus has moved into it, so its placement has settled
async function openDialog(page: Page, name: (typeof DIALOGS)[number]) {
  await trigger(page, name).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect
    .poll(() =>
      dialog.evaluate((element) => element.contains(document.activeElement)),
    )
    .toBe(true);
  return dialog;
}

// The chooser opened with Code's line open (COL-41), which holds the far moves and the widths. Code's, not Name's:
// Name is sticky on this page and its line holds only Narrower and Wider
async function codeLine(page: Page) {
  const dialog = await openDialog(page, "Columns");
  await pressMore(page, "Code");
  await expect(
    more(page, "Code"),
    "could not check: Code's line did not open",
  ).toHaveAttribute("aria-expanded", "true");
  for (const name of ["Move to start Code", "Narrower Code"])
    await expect(
      dialog.getByRole("button", { name, exact: true }),
      `could not check: Code's line shows no ${name}`,
    ).toHaveCount(1);
  return dialog;
}

// Opens the dialog by Enter on its trigger, so the walk starts with keyboard focus inside it
async function openByKey(page: Page, name: (typeof DIALOGS)[number]) {
  await trigger(page, name).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  // Opening moves focus into the dialog; a walk started before that would Tab away from the trigger
  await expect
    .poll(() =>
      dialog.evaluate((element) => element.contains(document.activeElement)),
    )
    .toBe(true);
  return dialog;
}

// Each shown target's name and size inside `scope`, a box's from the label that wraps it (its target); a box with no
// such label, or whose label the pointer does not hit at its centre once scrolled into view, is listed at size 0
const sizes = (scope: Locator) =>
  scope.evaluate((root, selector) => {
    const hit = (label: Element): boolean => {
      label.scrollIntoView({ block: "center", inline: "center" });
      const rect = label.getBoundingClientRect();
      const point = document.elementFromPoint(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
      );
      return point !== null && label.contains(point);
    };
    // The skip link is shown only while focused (A11Y-46, which also reads its focused size)
    const hidden = (element: Element) =>
      element.matches(".sdt-skip:not(:focus)");
    return [...root.querySelectorAll(selector)]
      .filter((element) => element.checkVisibility() && !hidden(element))
      .map((element) => {
        const label = element.closest("label");
        const box = !element.matches('input[type="checkbox"]')
          ? element.getBoundingClientRect()
          : label && hit(label)
            ? label.getBoundingClientRect()
            : undefined;
        const name =
          element.getAttribute("aria-label") ??
          element.closest("label")?.textContent?.trim() ??
          element.textContent?.trim() ??
          "";
        return {
          target: `${element.tagName.toLowerCase()} "${name}"`,
          width: Math.round((box?.width ?? 0) * 100) / 100,
          height: Math.round((box?.height ?? 0) * 100) / 100,
        };
      });
  }, TARGETS);

// Targets are shown (could not check otherwise) and none is under 24 by 24: polled until the layout gives that
const expectNoSmall = (scope: Locator) =>
  expect
    .poll(async () => {
      const found = await sizes(scope);
      return {
        shown: found.length > 0,
        small: found.filter(({ width, height }) => width < 24 || height < 24),
      };
    })
    .toEqual({ shown: true, small: [] });

// @spec("A11Y-39")
test.describe("A11Y-39: every pointer target is at least 24 by 24 CSS px while it is shown", () => {
  test.describe("the default view", () => {
    test.use(DEFAULT);

    test("no dialog open", async ({ page }) => {
      await start(page);
      await expectNoSmall(page.locator("main"));
    });

    for (const name of DIALOGS)
      test(`the dialog of "${name}" open: its controls`, async ({ page }) => {
        await start(page);
        const dialog = await openDialog(page, name);
        await expectNoSmall(dialog);
      });

    // The chooser's line holds more buttons (COL-41)
    test("the dialog of Columns open with Code's line open: its controls", async ({
      page,
    }) => {
      await start(page);
      await expectNoSmall(await codeLine(page));
    });

    // A box's target is its label: a press in the label's corner, away from the box, toggles it
    const PRESSES = [
      { box: "Select r1", dialog: undefined, then: "the row selected" },
      {
        box: "Select all rows on this page",
        dialog: undefined,
        then: "the page selected",
      },
      { box: "K-1", dialog: "Filter Code", then: "the option checked" },
      { box: "Code", dialog: "Columns", then: "Code hidden" },
    ] as const;
    for (const { box, dialog, then } of PRESSES)
      test(`a press in the corner of the label of "${box}": ${then}`, async ({
        page,
      }) => {
        await start(page);
        const scope = dialog ? await openDialog(page, dialog) : page;
        const target = scope.getByRole("checkbox", { name: box, exact: true });
        const before = await target.isChecked();
        await pressLabel(page, target);
        await expect(target).toBeChecked({ checked: !before });
        if (box === "Select all rows on this page")
          await expect(
            page.getByRole("checkbox", { name: "Select r30", exact: true }),
          ).toBeChecked();
      });
  });

  // The label changes the hit area only, on the full page (fixed 40 px box column, a line of 24 px or more): each box
  // of the header, r1 (one line) and r2 (five lines) is where it is drawn with the label unwrapped, no row is taller,
  // and each label fills its cell's content width. The header's and r1's labels draw nothing of their own, unfocused,
  // under the pointer, focused by keyboard and checked
  for (const density of ["normal", "compact"] as const)
    test(`density ${density}: the labels move no box, grow no row and draw nothing`, async ({
      page,
      browserName,
    }) => {
      await page.goto(
        density === "compact" ? "/full.html?density=compact" : "/full.html",
      );
      await expect(page.locator("table tbody tr")).toHaveCount(30);
      const names = ["Select all rows on this page", "Select r1", "Select r2"];
      for (const name of names.slice(0, 2)) {
        const box = page.getByRole("checkbox", { name, exact: true });
        const label = box.locator("xpath=ancestor::label[1]");
        const own = () =>
          label.evaluate((element) => {
            const style = getComputedStyle(element);
            return {
              background: `${style.backgroundColor} ${style.backgroundImage}`,
              border: style.borderWidth,
              outline: style.outlineStyle,
              shadow: style.boxShadow,
              opacity: style.opacity,
              cursor: style.cursor,
            };
          });
        const unfocused = await own();
        // The label drew nothing: read once, after the frames in which a hover, focus or checked style would show
        const drawsNothing = async (message: string) => {
          await settled(page);
          await expect(readOnce(own), message).resolves.toEqual(unfocused);
        };
        expect(unfocused).toMatchObject({
          background: "rgba(0, 0, 0, 0) none",
          border: "0px",
          outline: "none",
          shadow: "none",
          opacity: "1",
        });
        await label.hover();
        await drawsNothing(`${name}, under the pointer`);
        await page.mouse.move(0, 0);
        await page.locator("h1").click();
        await page.keyboard.press(tabKey(browserName));
        await box.focus();
        await expect
          .poll(
            () => box.evaluate((element) => element.matches(":focus-visible")),
            { message: "could not check: the box is not focused by keyboard" },
          )
          .toBe(true);
        await drawsNothing(`${name}, focused`);
        await page.locator("h1").click();
        await box.check();
        await drawsNothing(`${name}, checked`);
        await box.uncheck();
      }
      const geometry = await page.evaluate((labels) => {
        const read = () => ({
          boxes: labels.map((name) => {
            const box = document
              .querySelector(`input[aria-label="${name}"]`)
              ?.getBoundingClientRect();
            return [box?.x, box?.y];
          }),
          rows: [...document.querySelectorAll(".sdt tr")].map(
            (row) => row.getBoundingClientRect().height,
          ),
        });
        // Each label's width less its cell's content width (the cell's width without padding and borders)
        const fill = labels.map((name) => {
          const label = document.querySelector(
            `input[aria-label="${name}"]`,
          )?.parentElement;
          const cell = label?.parentElement;
          if (!label || !cell) return Number.NaN;
          const style = getComputedStyle(cell);
          const sides = [
            style.paddingLeft,
            style.paddingRight,
            style.borderLeftWidth,
            style.borderRightWidth,
          ].reduce((sum, value) => sum + parseFloat(value), 0);
          return (
            label.getBoundingClientRect().width -
            (cell.getBoundingClientRect().width - sides)
          );
        });
        const wrapped = read();
        const labelsShown = [...document.querySelectorAll(".sdt-box")];
        for (const element of labelsShown)
          element.replaceWith(...element.childNodes);
        return { wrapped, unwrapped: read(), count: labelsShown.length, fill };
      }, names);
      expect(geometry.count, "could not check: no label").toBe(31);
      for (const [index, [x, y]] of geometry.wrapped.boxes.entries()) {
        const [ux, uy] = geometry.unwrapped.boxes[index] ?? [];
        expect(x, `could not check: no box ${names[index]}`).toBeDefined();
        expect(
          Math.abs((x ?? 0) - (ux ?? 0)),
          names[index],
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs((y ?? 0) - (uy ?? 0)),
          names[index],
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(geometry.fill[index] ?? Number.NaN),
          `${names[index]}: the label fills its cell's width`,
        ).toBeLessThanOrEqual(0.5);
      }
      for (const [index, height] of geometry.wrapped.rows.entries())
        expect(height, `row ${index}`).toBeLessThanOrEqual(
          (geometry.unwrapped.rows[index] ?? 0) + 0.5,
        );
    });

  // Below a line of 24 px the label is taller than the box's line, which sits at its top: the box is (24 - line) / 2
  // px higher than unwrapped. The selection page (no resizable columns) with a 14 px font on a 20 px line: 2 px, and
  // no row taller
  test("a 20 px line: the box sits 2 px higher than unwrapped, no row taller", async ({
    page,
  }) => {
    await page.route("**/assets/styles-*.css", async (route) => {
      const answer = await route.fetch();
      await route.fulfill({
        response: answer,
        body: `${await answer.text()}\n.sdt { font-size: 14px; line-height: 20px }`,
      });
    });
    await page.goto("/select.html");
    const box = page.getByRole("checkbox", {
      name: "Select row Beta",
      exact: true,
    });
    await expect(box, "could not check: the line is not 20 px").toHaveCSS(
      "line-height",
      "20px",
    );
    const read = () =>
      page.evaluate(() => ({
        box:
          document
            .querySelector('input[aria-label="Select row Beta"]')
            ?.getBoundingClientRect().y ?? Number.NaN,
        rows: [...document.querySelectorAll(".sdt tr")].map(
          (row) => row.getBoundingClientRect().height,
        ),
      }));
    const wrapped = await read();
    await page.evaluate(() => {
      for (const label of document.querySelectorAll(".sdt-box"))
        label.replaceWith(...label.childNodes);
    });
    const unwrapped = await read();
    expect(Math.abs(unwrapped.box - wrapped.box - 2)).toBeLessThanOrEqual(0.5);
    // On this page no row grows: its rows are taller than the label for other reasons (padding, the header's controls)
    expect(wrapped.rows.length).toBeGreaterThan(0);
    for (const [index, height] of wrapped.rows.entries())
      expect(height, `row ${index}`).toBeLessThanOrEqual(
        (unwrapped.rows[index] ?? 0) + 0.5,
      );
  });

  // A Shift press on a label away from its box selects no text: the label takes no part in the page's text selection,
  // so a press on r3's label and a Shift press on r8's highlight no band of rows (Firefox passes neither to its box)
  test("a press on one box's label, then Shift and a press on another's, selects no text", async ({
    page,
  }) => {
    await start(page);
    await pressLabel(
      page,
      page.getByRole("checkbox", { name: "Select r3", exact: true }),
    );
    await pressLabel(
      page,
      page.getByRole("checkbox", { name: "Select r8", exact: true }),
      true,
    );
    // Read once, after the frames in which a selection would be drawn: a poll would pass on the empty start
    await settled(page);
    await expect(
      readOnce(() => page.evaluate(() => getSelection()?.toString())),
    ).resolves.toBe("");
  });

  test.describe("the 320 view", () => {
    test.use(NARROW);

    test("no dialog open", async ({ page }) => {
      await start(page);
      await expectNoSmall(page.locator("main"));
    });
  });
});

// The page's walks run through the page's main element: the table and its pager (a `Pagination`, outside the table's
// root), each control of the package
// @spec("A11Y-45")
test.describe("A11Y-45: every control but the region shows a visible focus indicator when focused by keyboard", () => {
  test.use(DEFAULT);

  test("plain rows: Tab through every control", async ({
    page,
    browserName,
  }) => {
    await start(page);
    await page.locator("h1").click();
    const found = await walk(page, page.locator("main"), tabKey(browserName));
    expect(found).toEqual({ failures: [], missed: [] });
  });

  // The walk's list of controls to reach holds the selected row's box and details button
  test("the first row selected: Tab through every control", async ({
    page,
    browserName,
  }) => {
    await start(page);
    const box = page.getByRole("checkbox", { name: "Select r1", exact: true });
    await box.check();
    await expect(box).toBeChecked();
    await page.locator("h1").click();
    const found = await walk(page, page.locator("main"), tabKey(browserName));
    expect(found).toEqual({ failures: [], missed: [] });
    await expect(box).toBeChecked();
  });

  for (const name of DIALOGS)
    test(`the dialog of "${name}" open: Tab through its controls`, async ({
      page,
      browserName,
    }) => {
      await start(page);
      const dialog = await openByKey(page, name);
      const found = await walk(page, dialog, tabKey(browserName));
      expect(found).toEqual({ failures: [], missed: [] });
    });
});

// The zoom view (200 %) of PRD section 4.3 (the 320 view, NARROW, is above)
const ZOOM = { viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 };
// The spacing view: the default view's size, the page's spacing stylesheet linked (spec/site.md FULL-09)
const SPACING = DEFAULT;

// A pass: nothing found, and each part measured something, so a check that finds nothing to measure fails (the on-top
// checks skipped off the viewport are named in that failure); with a dialog open, its text and its controls were read
function expectClear(found: Clipping, dialogOpen = false): void {
  const { measured, skipped, inDialog, ...lists } = found;
  expect(lists).toEqual({
    overflow: [],
    spill: [],
    overlap: [],
    outside: [],
    dialog: "",
    shownHidden: [],
  });
  for (const [part, count] of Object.entries(measured))
    expect(
      count,
      `could not check: part ${part} measured nothing (${skipped} on-top checks skipped off the viewport)`,
    ).toBeGreaterThan(0);
  if (dialogOpen)
    for (const [part, count] of Object.entries(inDialog))
      expect(
        count,
        `could not check: the dialog's ${part} read nothing`,
      ).toBeGreaterThan(0);
  else expect(inDialog).toEqual({ text: 0, onTop: 0 });
}

// One text filter on Name and one option of Code's categorical filter, applied through their dialogs, so the badges
// show for parts (c) and (d). Each dialog is pressed in only once open (openDialog): a press while it still opens can
// miss it and close it (#954)
async function withBadges(page: Page): Promise<void> {
  await openDialog(page, "Filter Name");
  await page.getByLabel("Filter Name text").fill("a");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const code = await openDialog(page, "Filter Code");
  await code.getByRole("checkbox", { name: "K-1" }).check();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const badges = page.getByRole("button", { name: /^Clear filter / });
  await expect(badges, "could not check: the badges do not show").toHaveCount(
    2,
  );
  for (const badge of await badges.all()) await expect(badge).toBeVisible();
  // The filtered rows have arrived: fewer than the list's 30, at least one
  await expect(page.locator("table tbody tr")).not.toHaveCount(30);
  await expect(page.locator("table tbody tr").first()).toBeVisible();
}

// The full page's loading state (FULL-07), the page clock run 6 seconds, so the progress indicator shows "Still
// loading" and "Cancel" (STATE-12)
async function loading(page: Page, query = ""): Promise<void> {
  await openPaused(page, `/full.html?status=loading${query}`);
  await page.clock.runFor(6000);
  // The bar is 0 tall and animates its width in real time: attached, not visible
  await expect(page.locator("[data-sdt-progress]")).toBeAttached();
  await expect(page.getByText("Still loading")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeVisible();
  // The header row in view: in the 320 view the toolbar's lines (the page's criteria and actions among them) push it
  // below the viewport, where the on-top checks of its sticky controls cannot read
  await page
    .getByRole("columnheader", { name: /^Name/ })
    .scrollIntoViewIfNeeded();
}

// @spec("A11Y-40")
test.describe("A11Y-40: in the zoom view the clipping check passes", () => {
  test.use(ZOOM);
  test("the full page with two filters applied", async ({ page }) => {
    await start(page);
    await withBadges(page);
    expectClear(await clipping(page));
  });
  test("the full page loading: the progress indicator, Still loading and Cancel", async ({
    page,
  }) => {
    await loading(page);
    expectClear(await clipping(page));
  });
});

// The table scrolls sideways inside the region, which WCAG 1.4.10 exempts; what surrounds it must not
async function scrollsSideways(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page
          .locator(".sdt-region")
          .evaluate((region) => region.scrollWidth > region.clientWidth),
      { message: "could not check: the table fits the 320 view" },
    )
    .toBe(true);
}

// @spec("A11Y-41")
test.describe("A11Y-41: in the 320 view the clipping check passes", () => {
  test.use(NARROW);
  test("the full page with two filters applied", async ({ page }) => {
    await start(page);
    await withBadges(page);
    await scrollsSideways(page);
    expectClear(await clipping(page));
  });
  test("the full page loading: the progress indicator, Still loading and Cancel", async ({
    page,
  }) => {
    await loading(page);
    expectClear(await clipping(page));
  });
});

// The spacing view, with its values asserted first. They are read on r1's Name cell; the loading state shows no body
// row, so there they are read on the Name header cell (the box and details columns come first)
// @spec("A11Y-42")
test.describe("A11Y-42: in the spacing view the clipping check passes", () => {
  test.use(SPACING);
  test("the full page with two filters applied", async ({ page }) => {
    await start(page, "?spacing");
    await expectSpacing(page);
    await withBadges(page);
    expectClear(await clipping(page));
  });
  test("the full page loading: the progress indicator, Still loading and Cancel", async ({
    page,
  }) => {
    await loading(page, "&spacing");
    await expectSpacing(page, "table thead tr > :nth-child(3)");
    expectClear(await clipping(page));
  });
});

// Each dialog opened by its trigger and left open while the check runs
// @spec("A11Y-49")
test.describe("A11Y-49: with each dialog open the clipping check passes and the dialog lies within the viewport", () => {
  for (const [view, use, query] of [
    ["zoom", ZOOM, ""],
    ["320", NARROW, ""],
    ["spacing", SPACING, "?spacing"],
  ] as const)
    test.describe(`the ${view} view`, () => {
      test.use(use);
      for (const name of DIALOGS)
        test(`the dialog of "${name}" open`, async ({ page }) => {
          await start(page, query);
          if (query !== "") await expectSpacing(page);
          await openDialog(page, name);
          expectClear(await clipping(page), true);
        });
      // The chooser with Code's line open: its buttons are in the check too
      test('the dialog of "Columns" open with Code\'s line open', async ({
        page,
      }) => {
        await start(page, query);
        if (query !== "") await expectSpacing(page);
        await codeLine(page);
        expectClear(await clipping(page), true);
      });
    });
});

const CODE_LINE = "Columns, Code's line open";

// Closes the open dialog with Escape and waits until it is gone, so the next state starts from the page alone
async function closeDialog(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog"),
    "could not check: the dialog did not close",
  ).toHaveCount(0);
}

// The states a compact row walks on one page load, each a named step: no dialog, then each dialog and the chooser
// with Code's line open, each closed before the next. The page load is the rows' cost (one load per state cost 3 to 5
// minutes per engine in CI, #880)
const STATES = [...DIALOGS, CODE_LINE] as const;
const openState = (page: Page, name: (typeof STATES)[number]) =>
  name === CODE_LINE ? codeLine(page) : openDialog(page, name);

// @spec("THEME-22")
test.describe("THEME-22: in the compact view every pointer target is at least 24 by 24 CSS px", () => {
  // A walk is up to six states on one load: 90 s, as the forced walks (full-forced.spec.ts), not the default 30
  test.describe.configure({ timeout: 90_000 });
  for (const tokens of SETS)
    for (const [view, use, open] of [
      ["default", DEFAULT, STATES],
      ["320", NARROW, []],
    ] as const)
      test.describe(`the ${tokens} set, the ${view} view`, () => {
        test.use(use);
        test("no dialog, then each dialog open: their controls", async ({
          page,
        }) => {
          await start(page, `?${compact(tokens)}`);
          await compactOn(page, tokens);
          await test.step("no dialog", async () => {
            await expectNoSmall(page.locator("main"));
          });
          for (const name of open)
            await test.step(`${name}: its controls`, async () => {
              await expectNoSmall(await openState(page, name));
              await closeDialog(page);
            });
        });
      });
});

// @spec("THEME-42")
test.describe("THEME-42: in the compact view the clipping check passes in the zoom, 320 and spacing views", () => {
  // A walk is up to six states on one load: 90 s, as the forced walks (full-forced.spec.ts), not the default 30
  test.describe.configure({ timeout: 90_000 });
  for (const tokens of SETS)
    for (const [view, use, spacing] of [
      ["zoom", ZOOM, ""],
      ["320", NARROW, ""],
      ["spacing", SPACING, "&spacing"],
    ] as const)
      test.describe(`the ${tokens} set, the ${view} view`, () => {
        test.use(use);
        test("loading: the progress indicator, Still loading and Cancel", async ({
          page,
        }) => {
          await loading(page, `&${compact(tokens)}${spacing}`);
          await compactOn(page, tokens);
          if (spacing) await expectSpacing(page, "thead tr > :nth-child(3)");
          expectClear(await clipping(page));
        });
        // The filters last: they change the rows, and each dialog is checked on the page as loaded
        test("each dialog open, then two filters applied", async ({ page }) => {
          await start(page, `?${compact(tokens)}${spacing}`);
          await compactOn(page, tokens);
          if (spacing) await expectSpacing(page);
          for (const name of STATES)
            await test.step(`${name} open`, async () => {
              await openState(page, name);
              expectClear(await clipping(page), true);
              await closeDialog(page);
            });
          await test.step("two filters applied", async () => {
            await withBadges(page);
            if (view === "320") await scrollsSideways(page);
            expectClear(await clipping(page));
          });
        });
      });
});

// Where the pointer rests during a walk: r1 is striped and r2 plain; Name is the last sticky column (FULL-05); r3 is
// selected last (the spec lists it before the sticky cell), as selecting changes the state the other positions rest
// on; in each, the pointed row's own controls are focused while it is hovered
const POINTER = [
  ["a striped row", "tbody tr:nth-child(1) td:last-child"],
  ["a plain row", "tbody tr:nth-child(2) td:last-child"],
  ["a sticky cell", "tbody tr:nth-child(2) td.sdt-sticky"],
  ["a selected row", "tbody tr:nth-child(3) td:last-child"],
] as const;

// One page load per set walks every state as a named step, as THEME-22's rows do: the pointer positions, then each
// dialog opened by key and closed before the next. The pager and the dialogs lie outside the compact table and the
// pointer over r3 does not reach a dialog: their walks hold A11Y-45 under the three sets, not under the pointer; r3
// stays selected for them
// @spec("THEME-43")
test.describe("THEME-43: in the compact view every control but the region shows a visible focus indicator, also under the pointer", () => {
  test.use(DEFAULT);
  // Seven walks of every control on one load: 120 s, not the default 30
  test.describe.configure({ timeout: 120_000 });
  for (const tokens of SETS)
    test(`the ${tokens} set: Tab through every control under each pointer position, then each dialog`, async ({
      page,
      browserName,
    }) => {
      await start(page, `?${compact(tokens)}`);
      await compactOn(page, tokens);
      for (const [where, cell] of POINTER)
        await test.step(`the pointer over ${where}`, async () => {
          if (where === "a selected row") {
            const box = page.getByRole("checkbox", {
              name: "Select r3",
              exact: true,
            });
            await box.check();
            await expect(box).toBeChecked();
          }
          await page.locator("h1").click();
          const pointed = page.locator(cell).last();
          await pointed.hover();
          const row = await pointed.evaluateHandle(
            (element) => element.closest("tr") as Element,
          );
          await expect
            .poll(() => row.evaluate((element) => element.matches(":hover")), {
              message: "could not check: the pointer is not over the row",
            })
            .toBe(true);
          // Each control of the pointed row is focused with the row under the pointer (Tab scrolls; the pointer stays)
          let hovered = 0;
          const each: Each = async (name, element) => {
            const state = await element.evaluate(
              (control, under) => ({
                inRow: under.contains(control),
                hover: under.matches(":hover"),
              }),
              row,
            );
            if (!state.inRow) return [];
            if (!state.hover)
              return [`${name}: its row is not under the pointer`];
            hovered += 1;
            return [];
          };
          const found = await walk(
            page,
            page.locator("main"),
            tabKey(browserName),
            { each },
          );
          expect(found).toEqual({ failures: [], missed: [] });
          expect(
            hovered,
            "could not check: no control of the row was focused under the pointer",
          ).toBeGreaterThan(0);
        });
      for (const name of DIALOGS)
        await test.step(`the dialog of "${name}" open`, async () => {
          const dialog = await openByKey(page, name);
          const found = await walk(page, dialog, tabKey(browserName));
          expect(found).toEqual({ failures: [], missed: [] });
          await closeDialog(page);
        });
    });
});
