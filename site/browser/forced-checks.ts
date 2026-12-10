// The forced-colours checks of A11Y-11 (spec/table.md) that site/browser/forced.ts (Chromium's emulation) and
// windows/contrast.ts (a real Windows contrast theme) both run, written once. The two runs load @playwright/test from
// different installs (the root's, and windows/'s own, which has no root beside it on the Windows runner), so this
// module imports nothing at run time: only types, erased; the run's `expect` and the way it reports two shots come in
// as arguments of `forcedChecks`.
//   "drawn": a shot of the element's box differs from a shot of the same box with the element `visibility: hidden`
//   a focus row's box: the control's box grown by 8 CSS px on each side
import type { ElementHandle, Expect, Locator, Page } from "@playwright/test";

export type Clip = { x: number; y: number; width: number; height: number };

// Two shots (each named) must look alike (`alike`) or differ; `message` tells what a failure means
export type Shots = (
  alike: boolean,
  pair: [[string, Buffer], [string, Buffer]],
  message: string,
) => Promise<void>;

export const shot = (page: Page, clip: Clip) =>
  page.screenshot({ clip, animations: "disabled", caret: "hide" });

// The element's box, grown by `grow` CSS px on each side and kept inside the viewport's client area: the window's
// scroll bars are the engine's, not the component's, and Chrome and Edge redrew a pixel of one between two shots
// (MEASURED, Export on /table.html?cols=30 in the run of #506)
export async function clipOf(
  page: Page,
  element: Locator | ElementHandle,
  grow = 0,
): Promise<Clip> {
  const box = await element.boundingBox();
  if (!box || !box.width || !box.height)
    throw new Error("could not check: the element has no box");
  const size = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  }));
  const x = Math.max(0, box.x - grow);
  const y = Math.max(0, box.y - grow);
  return {
    x,
    y,
    width: Math.min(size.width, box.x + box.width + grow) - x,
    height: Math.min(size.height, box.y + box.height + grow) - y,
  };
}

// Inline style through the CSSOM (the site's policy allows no inline <style>); null removes the property
export const style = (
  element: ElementHandle,
  props: Record<string, string | null>,
) =>
  element.evaluate((el, next) => {
    for (const [name, value] of Object.entries(next))
      if (value === null) (el as HTMLElement).style.removeProperty(name);
      else (el as HTMLElement).style.setProperty(name, value, "important");
  }, props);

// The window's and every region's scroll positions, which a pair of shots must share
const scrolls = (page: Page) =>
  page.evaluate(() => [
    window.scrollX,
    window.scrollY,
    ...[...document.querySelectorAll('[role="region"]')].flatMap((r) => [
      r.scrollLeft,
      r.scrollTop,
    ]),
  ]);

// The planted break of a drawn row: no text, border, background or outline, and a mark drawn by box-shadow only. The
// background colour goes too: the theme keeps a button's, and Try again's rounded corners, since #452, came out one
// step off the page's colour (MEASURED in the shots of Windows run 47569150313; that the colour is the cause, INFERRED,
// and the plant fails since)
const SHADOW_ONLY = {
  appearance: "none",
  display: "inline-block",
  "font-size": "0",
  "border-style": "none",
  "background-color": "transparent",
  "background-image": "none",
  "outline-style": "none",
  "min-block-size": "8px",
  "min-inline-size": "8px",
  "box-shadow": "inset 0 0 0 4px rgb(255, 0, 0)",
};
const NO_SHADOW_ONLY = Object.fromEntries(
  Object.keys(SHADOW_ONLY).map((name) => [name, null]),
);

// The planted break of a box row: the box drawn by nothing but a box-shadow, one shadow per state, so its states differ
// only where the shadow is painted
const STATE_SHADOWS = [
  "inset 0 0 0 1px rgb(255, 0, 0)",
  "inset 0 0 0 4px rgb(255, 0, 0)",
  "inset 0 -4px 0 0 rgb(255, 0, 0)",
];

export function forcedChecks({
  expect,
  shots,
}: {
  expect: Expect;
  shots: Shots;
}) {
  // The four shots of a focus row on the control that holds the keyboard focus: focused and unfocused, and the same
  // with its outline and border taken away and a box-shadow ring in their place (the planted break). Chrome and Edge
  // paint a focused field's border in the theme's Highlight colour (MEASURED, the fields and the select after #452),
  // so the break takes the border with the outline. Forced colours override caret-color, so Playwright's caret hiding
  // fails in a text field and the caret alone would make focused and unfocused differ (MEASURED in Chromium's
  // emulation): a text field's text start is moved out of its box for the shots. The shots must not scroll the page;
  // the break comes last, since taking the border away may shrink the page (and clamp its scroll), its box is measured
  // again for its own shots, and the scroll position is put back. The element ends unfocused; the caller gives focus back, for the next Tab.
  async function focusShots(
    page: Page,
    name: string,
    element: ElementHandle,
  ): Promise<{
    focused: Buffer;
    unfocused: Buffer;
    brokenFocused: Buffer;
    brokenUnfocused: Buffer;
  }> {
    const clip = await clipOf(page, element, 8);
    const typed = await element.evaluate((el) =>
      (el as Element).matches("input, textarea"),
    );
    if (typed) await style(element, { "text-indent": "-10000px" });
    const before = await scrolls(page);
    const focused = await shot(page, clip);
    await element.evaluate((el) => (el as HTMLElement).blur());
    const unfocused = await shot(page, clip);
    expect(await scrolls(page), `${name}: a shot scrolled the page`).toEqual(
      before,
    );
    await element.evaluate((el) =>
      (el as HTMLElement).focus({ preventScroll: true }),
    );
    await style(element, {
      "outline-style": "none",
      "border-style": "none",
      "box-shadow": "0 0 0 3px rgb(255, 0, 0)",
    });
    // Measured again: the break may have moved the element (a clamped scroll), and its shots must hold the element
    const brokenClip = await clipOf(page, element, 8);
    const brokenFocused = await shot(page, brokenClip);
    await element.evaluate((el) => (el as HTMLElement).blur());
    await style(element, { "box-shadow": null });
    const brokenUnfocused = await shot(page, brokenClip);
    await style(element, { "outline-style": null, "border-style": null });
    if (typed) await style(element, { "text-indent": null });
    await page.evaluate(([x, y]) => window.scrollTo(x ?? 0, y ?? 0), before);
    return { focused, unfocused, brokenFocused, brokenUnfocused };
  }

  // The skip link's focus row (A11Y-11): unfocused it is hidden (A11Y-46), so its focused shot is held against the
  // same, still focused, with `outline-style: none` and `box-shadow: none` set through the CSSOM ("bare"); then the same
  // pair on the planted break, its outline and border taken away and a box-shadow ring in their place. It keeps focus.
  async function skipShots(
    page: Page,
    element: ElementHandle,
  ): Promise<{
    focused: Buffer;
    bare: Buffer;
    brokenFocused: Buffer;
    brokenBare: Buffer;
  }> {
    const clip = await clipOf(page, element, 8);
    const bareOf = async () => {
      await style(element, { "outline-style": "none", "box-shadow": "none" });
      const taken = await shot(page, clip);
      await style(element, { "outline-style": null, "box-shadow": null });
      return taken;
    };
    const focused = await shot(page, clip);
    const bare = await bareOf();
    await style(element, {
      "outline-style": "none",
      "border-style": "none",
      "box-shadow": "0 0 0 3px rgb(255, 0, 0)",
    });
    const brokenFocused = await shot(page, clip);
    const brokenBare = await bareOf();
    await style(element, { "border-style": null });
    return { focused, bare, brokenFocused, brokenBare };
  }

  // "drawn": the element's box differs from the same box with the element hidden. A handle, not a locator: a hidden
  // element leaves the accessibility tree a role locator reads.
  async function drawn(
    page: Page,
    element: ElementHandle,
  ): Promise<[[string, Buffer], [string, Buffer]]> {
    const clip = await clipOf(page, element);
    const shown = await shot(page, clip);
    await style(element, { visibility: "hidden" });
    const hidden = await shot(page, clip);
    await style(element, { visibility: null });
    return [
      ["shown", shown],
      ["hidden", hidden],
    ];
  }

  // "Drawn", without the planted break: the reading in the page's own colours, where a box-shadow is painted and the
  // break would be drawn too. A finite animation (the progress indicator grows from its centre in 5 s of real time) is
  // run to its end first, so the box measured is the box shot. Returns the element's handle
  async function expectPainted(
    found: Locator,
    name: string,
  ): Promise<ElementHandle<HTMLElement | SVGElement>> {
    await expect(found, `could not check: ${name} is not shown`).toBeVisible();
    const element = await found.elementHandle();
    if (!element) throw new Error(`could not check: no ${name}`);
    await element.evaluate((el) => {
      for (const animation of el.getAnimations()) animation.finish();
    });
    await shots(
      false,
      await drawn(found.page(), element),
      `${name} is not drawn`,
    );
    return element;
  }

  // "Drawn", and not drawn when the element is the planted break (a mark by box-shadow only). `unclassed`: the
  // element's mark is a pseudo-element, which the CSSOM cannot style (a separator's line is its ::before's border), so
  // the planted break also takes the element's class away; the box the class gave it is kept inline, so the break is
  // shot in the same box as the element
  async function expectDrawn(
    found: Locator,
    name: string,
    unclassed = false,
  ): Promise<void> {
    const page = found.page();
    const element = await expectPainted(found, name);
    const classes = await element.evaluate(
      (el) => el.getAttribute("class") ?? "",
    );
    const clip = unclassed ? await clipOf(page, element) : null;
    const kept = unclassed
      ? await element.evaluate((el) => {
          const computed = getComputedStyle(el);
          const box = Object.fromEntries(
            ["float", "width", "height", "margin-left", "margin-right"].map(
              (property) => [property, computed.getPropertyValue(property)],
            ),
          );
          el.removeAttribute("class");
          return box;
        })
      : {};
    await style(element, { ...SHADOW_ONLY, ...kept });
    if (clip)
      expect(
        await clipOf(page, element),
        `could not check: ${name}'s planted break moved its box`,
      ).toEqual(clip);
    await shots(
      true,
      await drawn(page, element),
      `${name}: the planted break (a mark drawn by box-shadow only) is still drawn, so the check cannot fail`,
    );
    await style(element, {
      ...NO_SHADOW_ONLY,
      ...Object.fromEntries(Object.keys(kept).map((k) => [k, null])),
    });
    if (unclassed)
      await element.evaluate(
        (el, value) => el.setAttribute("class", value),
        classes,
      );
  }

  // A box's states differ pairwise, and, `planted` (forced colours), its planted break's do not. `states` puts the box in
  // each state, in order; the box is unfocused and the pointer outside for each shot, and every shot is of the box's box
  // as found, once two reads a frame apart agree (an opened dialog may still be placed), which no state may move
  async function expectStatesDiffer(
    found: Locator,
    name: string,
    states: [string, () => Promise<void>][],
    planted = true,
  ): Promise<void> {
    if (states.length > STATE_SHADOWS.length)
      throw new Error(`could not check: ${name} has more states than shadows`);
    await expect(found, `could not check: ${name} is not shown`).toBeVisible();
    const page = found.page();
    const element = await found.elementHandle();
    if (!element) throw new Error(`could not check: no ${name}`);
    let clip = await clipOf(page, element);
    await expect
      .poll(async () => {
        await page.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(resolve)),
        );
        const last = clip;
        clip = await clipOf(page, element);
        return JSON.stringify(clip) === JSON.stringify(last);
      }, `could not check: ${name} does not keep still`)
      .toBe(true);
    const all: { real: [string, Buffer]; broken?: [string, Buffer] }[] = [];
    for (const [i, [state, enter]] of states.entries()) {
      await enter();
      await element.evaluate((el) => (el as HTMLElement).blur());
      await page.mouse.move(0, 0);
      expect(
        await clipOf(page, element),
        `could not check: ${name} moved when ${state}`,
      ).toEqual(clip);
      const real: [string, Buffer] = [state, await shot(page, clip)];
      if (!planted) {
        all.push({ real });
        continue;
      }
      await style(element, {
        ...SHADOW_ONLY,
        "box-shadow": STATE_SHADOWS[i] ?? "none",
      });
      const broken: [string, Buffer] = [state, await shot(page, clip)];
      await style(element, NO_SHADOW_ONLY);
      all.push({ real, broken });
    }
    for (const [i, a] of all.entries())
      for (const b of all.slice(i + 1)) {
        await shots(
          false,
          [a.real, b.real],
          `${name}: ${a.real[0]} and ${b.real[0]} look the same`,
        );
        if (a.broken && b.broken)
          await shots(
            true,
            [a.broken, b.broken],
            `${name}: the planted break (${a.real[0]} and ${b.real[0]} told apart by box-shadow only) still differs, so the check cannot fail`,
          );
      }
  }

  return {
    expectDrawn,
    expectPainted,
    expectStatesDiffer,
    focusShots,
    skipShots,
  };
}
