// The views statements of spec/table.md section 16 on the full page (spec/site.md FULL-01): every feature on, 30 rows,
// no dialog open unless a test opens one. This part: the pointer targets' size (A11Y-39) and the focus indicator of
// every control (A11Y-45). The clipping check, the spacing view, right to left and the loading states come later.
import {
  expect,
  test,
  type ElementHandle,
  type Locator,
  type Page,
} from "./fixture.ts";
import { alphaOf, pressLabel, tabKey } from "./reads.ts";

const DEFAULT = { viewport: { width: 1280, height: 800 } };
const NARROW = { viewport: { width: 320, height: 256 }, deviceScaleFactor: 4 };

// What the component renders a pointer can hit: its buttons, links, fields, boxes, separators and grips. The full
// page's own snippets hold no control, so everything in the root is the component's
const TARGETS = 'button, a[href], input, select, [role="separator"], .sdt-grip';

// The dialogs: the text filter's, the categorical filter's and the column chooser
const DIALOGS = ["Filter Name", "Filter Code", "Columns"] as const;

async function start(page: Page): Promise<void> {
  await page.goto("/full.html");
  await expect(page.locator("table tbody tr")).toHaveCount(30);
}

const trigger = (page: Page, name: (typeof DIALOGS)[number]) =>
  page.getByRole("button", { name, exact: true });

async function openDialog(page: Page, name: (typeof DIALOGS)[number]) {
  await trigger(page, name).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

// Each shown target's name and size inside `scope`, a box's from the label that wraps it (its target); a box with no
// such label, or whose label the pointer does not hit at its centre once scrolled into view, is listed at size 0.
// Could not check when no target is shown
async function sizes(scope: Locator) {
  const found = await scope.evaluate((root, selector) => {
    const hit = (label: Element): boolean => {
      label.scrollIntoView({ block: "center", inline: "center" });
      const rect = label.getBoundingClientRect();
      const point = document.elementFromPoint(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
      );
      return point !== null && label.contains(point);
    };
    return [...root.querySelectorAll(selector)]
      .filter((element) => element.checkVisibility())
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
  expect(found.length, "could not check: no target shown").toBeGreaterThan(0);
  return found;
}

const small = (found: Awaited<ReturnType<typeof sizes>>) =>
  found.filter(({ width, height }) => width < 24 || height < 24);

// @spec("A11Y-39")
test.describe("A11Y-39: every pointer target is at least 24 by 24 CSS px while it is shown", () => {
  test.describe("the default view", () => {
    test.use(DEFAULT);

    test("no dialog open", async ({ page }) => {
      await start(page);
      expect(small(await sizes(page.locator(".sdt")))).toEqual([]);
    });

    for (const name of DIALOGS)
      test(`the dialog of "${name}" open: its controls`, async ({ page }) => {
        await start(page);
        const dialog = await openDialog(page, name);
        expect(small(await sizes(dialog))).toEqual([]);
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
        expect(unfocused).toMatchObject({
          background: "rgba(0, 0, 0, 0) none",
          border: "0px",
          outline: "none",
          shadow: "none",
          opacity: "1",
        });
        await label.hover();
        expect(await own(), `${name}, under the pointer`).toEqual(unfocused);
        await page.mouse.move(0, 0);
        await page.locator("h1").click();
        await page.keyboard.press(tabKey(browserName));
        await box.focus();
        expect(
          await box.evaluate((element) => element.matches(":focus-visible")),
          "could not check: the box is not focused by keyboard",
        ).toBe(true);
        expect(await own(), `${name}, focused`).toEqual(unfocused);
        await page.locator("h1").click();
        await box.check();
        expect(await own(), `${name}, checked`).toEqual(unfocused);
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
    expect(
      await box.evaluate((element) => getComputedStyle(element).lineHeight),
      "could not check: the line is not 20 px",
    ).toBe("20px");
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
    expect(await page.evaluate(() => getSelection()?.toString())).toBe("");
  });

  test.describe("the 320 view", () => {
    test.use(NARROW);

    test("no dialog open", async ({ page }) => {
      await start(page);
      expect(small(await sizes(page.locator(".sdt")))).toEqual([]);
    });
  });
});

// A focus indicator as A11Y-45 reads it: the computed outline, and each box-shadow entry's colour and its largest
// length (spread or blur; an offset alone draws no ring around the box)
type Indicator = {
  outline: { style: string; width: number; color: string };
  shadows: { color: string; size: number }[];
};
type Looks = {
  read: (element: Element) => Indicator;
  before: Map<Element, Indicator>;
  expected: Element[];
  reached: Set<Element>;
  nameOf: (element: Element) => string;
};

// Read before the walk: every element's indicator inside `root` but the focused one's (a dialog closes once Tab leaves
// it, so its last control's unfocused style is read now), and the controls the walk must reach: those inside `root`
// that are shown, enabled and in the Tab order, the region left out
const lookAll = (root: ElementHandle) =>
  root.evaluateHandle((scope: Element): Looks => {
    const read = (element: Element): Indicator => {
      const style = getComputedStyle(element);
      const shadows =
        style.boxShadow === "none"
          ? []
          : style.boxShadow.split(/,(?![^(]*\))/).map((entry) => {
              const color =
                /(?:rgba?|color|oklch|lab|lch|hsl)\([^)]*\)/.exec(entry)?.[0] ??
                "";
              const lengths = [
                ...entry.replace(color, "").matchAll(/-?[\d.]+px/g),
              ].map((match) => parseFloat(match[0]));
              return { color, size: Math.max(0, ...lengths.slice(2)) };
            });
      return {
        outline: {
          style: style.outlineStyle,
          width: parseFloat(style.outlineWidth),
          color: style.outlineColor,
        },
        shadows,
      };
    };
    const nameOf = (element: Element): string => {
      const name =
        element.getAttribute("aria-label") ??
        element.closest("label")?.textContent?.trim() ??
        element.textContent?.trim() ??
        "";
      return `${element.tagName.toLowerCase()} "${name.slice(0, 40)}"`;
    };
    const before = new Map<Element, Indicator>();
    for (const element of scope.querySelectorAll("*"))
      if (element !== document.activeElement)
        before.set(element, read(element));
    const expected = [
      ...scope.querySelectorAll<HTMLElement>(
        'button, input, select, textarea, a[href], [role="separator"], [tabindex]',
      ),
    ].filter(
      (element) =>
        !element.matches(":disabled, .sdt-region, .sdt-grip") &&
        element.checkVisibility(),
    );
    return { read, before, expected, reached: new Set(), nameOf };
  });

// Drawn: an outline of at least 1 px that is not transparent, or such a box-shadow entry
const drawn = ({ outline, shadows }: Indicator): boolean =>
  (outline.style !== "none" &&
    outline.width >= 1 &&
    alphaOf(outline.color) > 0) ||
  shadows.some(({ color, size }) => size >= 1 && alphaOf(color) > 0);

// The focused element: its handle, a name for a failure's message, and whether it is the region or inside `root`
async function focusedIn(page: Page, root: ElementHandle) {
  const handle = await page.evaluateHandle(() => document.activeElement);
  const element = handle.asElement();
  if (element === null) return undefined;
  return element
    .evaluate((focused: Element, scope) => {
      const name =
        focused.getAttribute("aria-label") ?? focused.textContent?.trim() ?? "";
      return {
        name: `${focused.tagName.toLowerCase()} "${name.slice(0, 40)}"`,
        region: focused.matches(".sdt-region"),
        inside: scope.contains(focused),
        visible: focused.matches(":focus-visible"),
      };
    }, root)
    .then((read) => ({ ...read, element }));
}

// From where focus is, presses `tab` into `scope` and through every stop inside it until focus leaves it. Each
// control but the region is read focused and compared with its unfocused style, read before the walk. Returns the
// controls that fail, by name, and those that were in the Tab order before the walk but not reached
async function walk(page: Page, scope: Locator, tab: string) {
  const root = await scope.elementHandle();
  if (root === null) throw new Error("could not check: no scope");
  const looks = await lookAll(root);
  const failures: string[] = [];
  const judge = (name: string, focused: Indicator, unfocused: Indicator) => {
    if (!drawn(focused)) failures.push(`${name}: no indicator drawn`);
    else if (JSON.stringify(focused) === JSON.stringify(unfocused))
      failures.push(`${name}: focused and unfocused alike`);
  };
  let entered = false;
  let left = false;
  for (let step = 0; step < 200 && !left; step += 1) {
    const stop = await focusedIn(page, root);
    if (stop?.inside) {
      entered = true;
      if (!stop.region) {
        expect(
          stop.visible,
          `could not check: ${stop.name} does not match :focus-visible`,
        ).toBe(true);
        // The control focused before the walk (a dialog's first) has no unfocused style read yet: focus leaves it for
        // none (a dialog stays open while focus goes nowhere) and comes back by script, which keeps the keyboard's
        // :focus-visible
        const [focused, unfocused] = await looks.evaluate((all, element) => {
          all.reached.add(element);
          const now = all.read(element);
          const unread = all.before.get(element);
          if (unread !== undefined) return [now, unread] as const;
          (element as HTMLElement).blur();
          const away = all.read(element);
          (element as HTMLElement).focus();
          return [now, away] as const;
        }, stop.element);
        expect(
          await stop.element.evaluate((element) =>
            element.matches(":focus-visible"),
          ),
          `could not check: ${stop.name} lost :focus-visible`,
        ).toBe(true);
        judge(stop.name, focused, unfocused);
      }
    } else left = entered;
    if (!left) await page.keyboard.press(tab);
  }
  expect(entered, "could not check: focus never entered the scope").toBe(true);
  expect(left, "could not check: more than 200 Tab stops").toBe(true);
  const missed = await looks.evaluate((all) =>
    all.expected.filter((element) => !all.reached.has(element)).map(all.nameOf),
  );
  const count = await looks.evaluate((all) => all.expected.length);
  expect(count, "could not check: no control in the Tab order").toBeGreaterThan(
    0,
  );
  return { failures, missed };
}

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
    expect(await walk(page, page.locator("main"), tabKey(browserName))).toEqual(
      { failures: [], missed: [] },
    );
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
    expect(await walk(page, page.locator("main"), tabKey(browserName))).toEqual(
      { failures: [], missed: [] },
    );
    await expect(box).toBeChecked();
  });

  for (const name of DIALOGS)
    test(`the dialog of "${name}" open: Tab through its controls`, async ({
      page,
      browserName,
    }) => {
      await start(page);
      await trigger(page, name).focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      // Opening moves focus into the dialog; a walk started before that would Tab away from the trigger
      await expect
        .poll(() =>
          dialog.evaluate((element) =>
            element.contains(document.activeElement),
          ),
        )
        .toBe(true);
      expect(await walk(page, dialog, tabKey(browserName))).toEqual({
        failures: [],
        missed: [],
      });
    });
});
