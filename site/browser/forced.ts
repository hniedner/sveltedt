// What A11Y-11's rows (spec/table.md) read in Chromium's forced-colours emulation: the shots, and the checks that each
// run also on a planted break of the same element, which they must fail (the statement's canary rule). The same
// checks as windows/contrast.ts, which runs them under a real Windows contrast theme: the checks themselves are
// written once, in forced-checks.ts, and this file gives them Chromium's `expect` and the comparison of two shots,
// `alike`.
// The specs also read some of them in the page's own colours in every engine, without the planted break
// (`expectPainted`, `focusDiffers`, `expectStatesDiffer` with `planted` false); windows/contrast.ts does not.
//   "differ": two shots of the same box are not `alike` (forced-checks.ts)
import { expect, type ElementHandle, type Page } from "./fixture.ts";
import { open } from "./csp.ts";
import {
  alike,
  clipOf,
  forcedChecks,
  shot,
  style,
  type Clip,
  type Shots,
} from "./forced-checks.ts";

export { clipOf, shot, style, type Clip } from "./forced-checks.ts";

const START = new Date("2026-01-01T00:00:00Z");

// Opens an address of the page with the page clock installed before it loads and paused 1 s after its start, so that
// nothing is due until a test runs time (`page.clock.runFor`); the policy header and listener are checked as `open`
export async function openPaused(page: Page, address: string): Promise<void> {
  await page.clock.install({ time: START });
  await page.clock.pauseAt(new Date(START.getTime() + 1000));
  await open(page, address);
}

// Forced colours are on: without them every row would test the page's own colours
export async function expectForcedColours(page: Page): Promise<void> {
  await expect(
    page.evaluate(() => matchMedia("(forced-colors: active)").matches),
    "could not check: forced colours is not on",
  ).resolves.toBe(true);
}

const shots: Shots = (same, [a, b], message) => {
  expect(alike(a[1], b[1]), message).toBe(same);
  return Promise.resolve();
};

export const {
  expectDrawn,
  expectPainted,
  expectStatesDiffer,
  focusShots,
  skipShots,
} = forcedChecks({
  expect,
  shots,
});

// The skip link (A11Y-46: hidden while unfocused), which has its own focus row
const isSkip = (element: ElementHandle) =>
  element.evaluate((el) => (el as Element).matches(".sdt-skip"));

// The skip link's focus row, as failures by `name`: focused, and focused bare (no outline, no box-shadow), differ; with
// `planted`, the planted break's pair must not. It keeps focus
async function skipShown(
  page: Page,
  name: string,
  element: ElementHandle,
  planted: boolean,
): Promise<string[]> {
  const { focused, bare, brokenFocused, brokenBare } = await skipShots(
    page,
    element,
  );
  return [
    ...(alike(focused, bare)
      ? [`${name}: focused and focused without its outline look the same`]
      : []),
    ...(planted && !alike(brokenFocused, brokenBare)
      ? [
          `${name}: the planted break (a focus ring drawn by box-shadow only) still differs, so the check cannot fail`,
        ]
      : []),
  ];
}

// A focus row on the control that holds the keyboard focus, as failures by `name`: focused and unfocused differ; and,
// with its outline and border taken away and a box-shadow ring in their place (the planted break), they do not. Focus
// is given back, for the next Tab
export async function focusShown(
  page: Page,
  name: string,
  element: ElementHandle,
): Promise<string[]> {
  if (await isSkip(element)) return skipShown(page, name, element, true);
  const failures: string[] = [];
  const { focused, unfocused, brokenFocused, brokenUnfocused } =
    await focusShots(page, name, element);
  if (alike(focused, unfocused))
    failures.push(`${name}: focused and unfocused look the same`);
  if (!alike(brokenFocused, brokenUnfocused))
    failures.push(
      `${name}: the planted break (a focus ring drawn by box-shadow only) still differs, so the check cannot fail`,
    );
  await element.evaluate((el) =>
    (el as HTMLElement).focus({ preventScroll: true }),
  );
  return failures;
}

// A focus row in the page's own colours, as failures by `name`: focused and unfocused differ; and, with its outline,
// border and box-shadow taken away and its colour held at the unfocused one (the planted break of these colours, where
// a box-shadow is painted; a separator's line takes its colour on focus), they do not. Its box is measured again for
// the break, which may shrink it. Focus is given back, for the next Tab. The skip link: its own row, with no planted
// break, which a painted box-shadow would draw
export async function focusDiffers(
  page: Page,
  name: string,
  element: ElementHandle,
): Promise<string[]> {
  if (await isSkip(element)) return skipShown(page, name, element, false);
  const failures: string[] = [];
  const pair = async (clip: Clip) => {
    const focused = await shot(page, clip);
    await element.evaluate((el) => (el as HTMLElement).blur());
    const unfocused = await shot(page, clip);
    await element.evaluate((el) =>
      (el as HTMLElement).focus({ preventScroll: true }),
    );
    return alike(focused, unfocused);
  };
  if (await pair(await clipOf(page, element, 8)))
    failures.push(
      `${name}: focused and unfocused look the same in the page's own colours`,
    );
  await element.evaluate((el) => (el as HTMLElement).blur());
  const colour = await element.evaluate(
    (el) => getComputedStyle(el as Element).color,
  );
  await element.evaluate((el) =>
    (el as HTMLElement).focus({ preventScroll: true }),
  );
  await style(element, {
    "outline-style": "none",
    "border-style": "none",
    "box-shadow": "none",
    color: colour,
  });
  if (!(await pair(await clipOf(page, element, 8))))
    failures.push(
      `${name}: the planted break (no outline, border or shadow) still differs, so the check cannot fail`,
    );
  await style(element, {
    "outline-style": null,
    "border-style": null,
    "box-shadow": null,
    color: null,
  });
  return failures;
}

// Tab until the focused control is the one `named` (its accessible name by aria-label or text, or its role "region"
// for the region), at most `limit` stops; the control's handle
export async function tabTo(
  page: Page,
  key: string,
  named: string,
  limit = 60,
): Promise<ElementHandle> {
  for (let step = 0; step < limit; step += 1) {
    const was = await page.evaluateHandle(() => document.activeElement);
    await page.keyboard.press(key);
    // Focus has moved before the new stop is read (no frames: the page clock is paused in some rows)
    await expect
      .poll(
        () => page.evaluate((from) => document.activeElement !== from, was),
        {
          message: `could not check: Tab did not move focus on the way to ${named}`,
        },
      )
      .toBe(true);
    await was.dispose();
    const handle = (
      await page.evaluateHandle(() => document.activeElement)
    ).asElement();
    if (
      handle &&
      (await handle.evaluate(
        (el, wanted) =>
          (
            el.getAttribute("aria-label") ??
            el.getAttribute("role") ??
            el.textContent ??
            ""
          ).trim() === wanted,
        named,
      ))
    ) {
      await expect
        .poll(
          () => handle.evaluate((el) => el.matches(":focus-visible")),
          `could not check: ${named} does not match :focus-visible`,
        )
        .toBe(true);
      return handle;
    }
  }
  throw new Error(`could not check: Tab never reached ${named}`);
}
