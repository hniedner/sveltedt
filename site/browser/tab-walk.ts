// The Tab walk of A11Y-45 (spec/table.md): from where focus is, through every stop inside a scope, reading each
// control's focus indicator (A11Y-45's own check) and, given `each`, handing every control to a further check (A11Y-11
// reads its screenshots there). Shared by views-a11y.spec.ts and full-forced.spec.ts.
import {
  expect,
  type ElementHandle,
  type Locator,
  type Page,
} from "@playwright/test";
import { alphaOf } from "./reads.ts";

// One Tab press, then the wait for its effect: focus is on another element. The walk reads the stop after it (the
// scope's last Tab lands outside it or on the body, never on the same element, or the walk would judge one stop for
// ever), so "another element" is the stop the walk expects. No frames wait here: none come on a page whose clock is
// paused
export async function pressTab(page: Page, key: string, toward: string) {
  const was = await page.evaluateHandle(() => document.activeElement);
  await page.keyboard.press(key);
  await expect
    .poll(() => page.evaluate((from) => document.activeElement !== from, was), {
      message: `could not check: Tab did not move focus on the way to ${toward}`,
    })
    .toBe(true);
  await was.dispose();
}

// A further check of the focused control: its failures, by name. It gives focus back to the control before it returns
export type Each = (name: string, element: ElementHandle) => Promise<string[]>;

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
// that are shown, enabled and in the Tab order (an element only script can focus, tabindex -1, is not), the region left
// out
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
        'button, input, select, textarea, a[href], [role="separator"], [tabindex]:not([tabindex="-1"])',
      ),
    ].filter(
      (element) =>
        !element.matches(":disabled, .sdt-region, .sdt-grip") &&
        element.checkVisibility(),
    );
    return { read, before, expected, reached: new Set(), nameOf };
  });

// Drawn: an outline of at least 1 px that is not transparent, or such a box-shadow entry
const indicatorDrawn = ({ outline, shadows }: Indicator): boolean =>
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
// control but the region is read focused and compared with its unfocused style, read before the walk (A11Y-45's
// check, left out with `indicator: false`), and handed to `each`. Returns the
// controls that fail, by name, and those that were in the Tab order before the walk but not reached
export async function walk(
  page: Page,
  scope: Locator,
  tab: string,
  options: { indicator?: boolean; each?: Each } = {},
) {
  const { indicator = true, each } = options;
  const root = await scope.elementHandle();
  if (root === null) throw new Error("could not check: no scope");
  const looks = await lookAll(root);
  const failures: string[] = [];
  const judge = (name: string, focused: Indicator, unfocused: Indicator) => {
    if (!indicatorDrawn(focused)) failures.push(`${name}: no indicator drawn`);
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
        await expect
          .poll(
            () =>
              stop.element.evaluate((element) =>
                element.matches(":focus-visible"),
              ),
            `could not check: ${stop.name} lost :focus-visible`,
          )
          .toBe(true);
        if (indicator) judge(stop.name, focused, unfocused);
        if (each) failures.push(...(await each(stop.name, stop.element)));
      }
    } else left = entered;
    if (!left)
      await pressTab(page, tab, `the stop after ${stop?.name ?? "the start"}`);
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
