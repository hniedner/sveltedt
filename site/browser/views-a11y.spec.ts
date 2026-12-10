// The views statements of spec/table.md section 16 on the full page (spec/site.md FULL-01): every feature on, 30 rows,
// no dialog open unless a test opens one. This part: the focus indicator of every control (A11Y-45) and the clipping
// check in the zoom, 320 and spacing views (A11Y-40, A11Y-41, A11Y-42, A11Y-49). The pointer targets' size, right to
// left and the loading states come later.
import {
  expect,
  test,
  type ElementHandle,
  type Locator,
  type Page,
} from "./fixture.ts";
import { clipping, type Clipping } from "./clipping.ts";
import { expectSpacing } from "./spacing.ts";
import { alphaOf, tabKey } from "./reads.ts";

const DEFAULT = { viewport: { width: 1280, height: 800 } };

// The dialogs: the text filter's, the categorical filter's and the column chooser
const DIALOGS = ["Filter Name", "Filter Code", "Columns"] as const;

async function start(page: Page, query = ""): Promise<void> {
  await page.goto(`/full.html${query}`);
  await expect(page.locator("table tbody tr")).toHaveCount(30);
}

const trigger = (page: Page, name: (typeof DIALOGS)[number]) =>
  page.getByRole("button", { name, exact: true });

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

// The zoom view (200 %) and the 320 view of PRD section 4.3
const ZOOM = { viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 };
const NARROW = { viewport: { width: 320, height: 256 }, deviceScaleFactor: 4 };
// The spacing view: the default view's size, the page's spacing stylesheet linked (spec/site.md FULL-08)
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
// show for parts (c) and (d)
async function withBadges(page: Page): Promise<void> {
  await trigger(page, "Filter Name").click();
  await page.getByLabel("Filter Name text").fill("a");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await trigger(page, "Filter Code").click();
  await page.getByRole("dialog").getByRole("checkbox", { name: "K-1" }).check();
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
}

// The progress indicator half of A11Y-40's and A11Y-41's examples ("Still loading", "Cancel") needs the full page's
// loading state and comes later: the spec's trace row gives PRD-A11 in part until then
// @spec("A11Y-40")
test.describe("A11Y-40: in the zoom view the clipping check passes", () => {
  test.use(ZOOM);
  test("the full page with two filters applied", async ({ page }) => {
    await start(page);
    await withBadges(page);
    expectClear(await clipping(page));
  });
});

// @spec("A11Y-41")
test.describe("A11Y-41: in the 320 view the clipping check passes", () => {
  test.use(NARROW);
  test("the full page with two filters applied", async ({ page }) => {
    await start(page);
    await withBadges(page);
    // The table scrolls sideways inside the region, which WCAG 1.4.10 exempts; what surrounds it must not
    expect(
      await page
        .locator(".sdt-region")
        .evaluate((region) => region.scrollWidth > region.clientWidth),
      "could not check: the table fits the 320 view",
    ).toBe(true);
    expectClear(await clipping(page));
  });
});

// The spacing view, with its values asserted first; its progress indicator half comes later, as A11Y-40's
// @spec("A11Y-42")
test.describe("A11Y-42: in the spacing view the clipping check passes", () => {
  test.use(SPACING);
  test("the full page with two filters applied", async ({ page }) => {
    await start(page, "?spacing");
    await expect(() => expectSpacing(page)).toPass();
    await withBadges(page);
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
          if (query !== "") await expect(() => expectSpacing(page)).toPass();
          await openDialog(page, name);
          expectClear(await clipping(page), true);
        });
    });
});
