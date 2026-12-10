// The views statements of spec/table.md section 16 on the full page (spec/site.md FULL-01): every feature on, 30 rows,
// no dialog open unless a test opens one. This part: the focus indicator of every control (A11Y-45). The pointer
// targets' size, the clipping check, the spacing view, right to left and the loading states come later.
import {
  expect,
  test,
  type ElementHandle,
  type Locator,
  type Page,
} from "./fixture.ts";
import { alphaOf } from "./reads.ts";

const DEFAULT = { viewport: { width: 1280, height: 800 } };

// The dialogs: the text filter's, the categorical filter's and the column chooser
const DIALOGS = ["Filter Name", "Filter Code", "Columns"] as const;

async function start(page: Page): Promise<void> {
  await page.goto("/full.html");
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
};

// The reader of an indicator, and every element's indicator inside `root` but the focused one's, read now: a dialog
// closes once Tab leaves it, so its last control's unfocused style is read before the walk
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
    const before = new Map<Element, Indicator>();
    for (const element of scope.querySelectorAll("*"))
      if (element !== document.activeElement)
        before.set(element, read(element));
    return { read, before };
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

// From where focus is, Tabs into `scope` and through every stop inside it until focus leaves it or comes back to the
// first stop (a dialog keeps it). Each control but the region is read focused and compared with its unfocused style:
// read before the walk, or, for the control focused then, once the next Tab has moved focus on. Returns the controls
// that fail, by name
async function walk(page: Page, scope: Locator): Promise<string[]> {
  const root = await scope.elementHandle();
  if (root === null) throw new Error("could not check: no scope");
  const looks = await lookAll(root);
  const failures: string[] = [];
  const judge = (name: string, focused: Indicator, unfocused: Indicator) => {
    if (!drawn(focused)) failures.push(`${name}: no indicator drawn`);
    else if (JSON.stringify(focused) === JSON.stringify(unfocused))
      failures.push(`${name}: focused and unfocused alike`);
  };
  let checked = 0;
  let done = false;
  let first: ElementHandle<Element> | undefined;
  let pending:
    | { name: string; element: ElementHandle<Element>; focused: Indicator }
    | undefined;
  for (let step = 0; step < 200; step += 1) {
    const stop = await focusedIn(page, root);
    if (pending !== undefined) {
      judge(
        pending.name,
        pending.focused,
        await looks.evaluate(
          (all, element) => all.read(element),
          pending.element,
        ),
      );
      pending = undefined;
    }
    if (stop?.inside) {
      if (
        first !== undefined &&
        (await stop.element.evaluate(
          (element, start) => element === start,
          first,
        ))
      ) {
        done = true;
        break;
      }
      first ??= stop.element;
      if (!stop.region) {
        expect(
          stop.visible,
          `could not check: ${stop.name} does not match :focus-visible`,
        ).toBe(true);
        const [focused, unfocused] = await looks.evaluate(
          (all, element) =>
            [all.read(element), all.before.get(element)] as const,
          stop.element,
        );
        if (unfocused === undefined)
          pending = { name: stop.name, element: stop.element, focused };
        else judge(stop.name, focused, unfocused);
        checked += 1;
      }
    } else if (first !== undefined) {
      done = true;
      break;
    }
    await page.keyboard.press("Tab");
  }
  expect(done, "could not check: more than 200 Tab stops").toBe(true);
  expect(checked, "could not check: no control reached by Tab").toBeGreaterThan(
    0,
  );
  return failures;
}

// @spec("A11Y-45")
test.describe("A11Y-45: every control but the region shows a visible focus indicator when focused by keyboard", () => {
  test.use(DEFAULT);

  test("plain rows: Tab through every control", async ({ page }) => {
    await start(page);
    await page.locator("h1").click();
    expect(await walk(page, page.locator(".sdt"))).toEqual([]);
  });

  test("the first row selected: Tab through every control", async ({
    page,
  }) => {
    await start(page);
    const box = page.locator("table tbody tr").first().getByRole("checkbox");
    await box.check();
    await expect(box).toBeChecked();
    await page.locator("h1").click();
    expect(await walk(page, page.locator(".sdt"))).toEqual([]);
  });

  for (const name of DIALOGS)
    test(`the dialog of "${name}" open: Tab through its controls`, async ({
      page,
    }) => {
      await start(page);
      await trigger(page, name).focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      expect(await walk(page, dialog)).toEqual([]);
    });
});
