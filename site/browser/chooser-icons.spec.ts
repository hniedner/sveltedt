// COL-43: the chooser's buttons show a glyph and no words, in a 24 by 24 box, muted until in use (spec/table.md
// section 12), against site/columns.html with `widths` `{}` and "More actions Code" pressed: Code's entry shows seven
// buttons. Focus "on the dialog" is the dialog itself (it has tabindex -1); the pointer "outside" is at the page's
// corner, which the rows assert lies outside the dialog.
import { expect, test, type Locator, type Page } from "./fixture.ts";
import {
  chooser,
  columnsButton,
  lineButton,
  pressMore,
  set,
} from "./columns-page.ts";
import { computed, contrast } from "./colours.ts";
import { tabKey } from "./reads.ts";

const SEVEN = [
  "Move earlier",
  "Move later",
  "More actions",
  "Move to start",
  "Move to end",
  "Narrower",
  "Wider",
] as const;
const TRANSPARENT = "rgba(0, 0, 0, 0)";
// COL-13's muted colour: the control border's fallback (PRD-T17)
const EDGE = "color-mix(in srgb, CanvasText 55%, Canvas)";

// The page with the chooser open and Code's line open, the pointer outside the dialog and focus on the dialog
async function start(page: Page, scheme?: string) {
  await page.goto("/columns.html");
  await set(page, { columnState: { hidden: [], widths: {} } });
  if (scheme !== undefined)
    await page.evaluate((value) => {
      document.documentElement.style.colorScheme = value;
    }, scheme);
  await columnsButton(page).click();
  await expect(
    chooser(page),
    "could not check: the chooser is not open",
  ).toHaveCount(1);
  await expect(
    chooser(page).locator("input:focus"),
    "could not check: the chooser gave no box focus",
  ).toHaveCount(1);
  await pressMore(page, "Code");
  await expect(
    chooser(page).getByRole("button"),
    "could not check: Code's entry does not show seven buttons",
  ).toHaveCount(3 * 3 + 4);
  await outside(page);
}
// The pointer at the page's corner and focus on the dialog
async function outside(page: Page) {
  const at = await chooser(page).boundingBox();
  expect(
    at !== null && (at.x > 0 || at.y > 0),
    "could not check: the dialog covers the page's corner",
  ).toBe(true);
  await page.mouse.move(0, 0);
  await chooser(page).focus();
  await expect(
    chooser(page),
    "could not check: the dialog has no focus",
  ).toBeFocused();
}
const canHover = (page: Page) =>
  page.evaluate(() => matchMedia("(hover: hover)").matches);

// A button's colour, its four border colours and its opacity, as the page computes them
const styleOf = (button: Locator) =>
  button.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      color: style.color,
      border: [
        style.borderTopColor,
        style.borderRightColor,
        style.borderBottomColor,
        style.borderLeftColor,
      ],
      opacity: style.opacity,
    };
  });
const sides = (colour: string): string[] => Array<string>(4).fill(colour);
// The values retry until they hold: a state the press or the pointer set shows on the next frame
const expectStyle = (
  button: Locator,
  expected: { color: string; border: string; opacity?: string },
) =>
  expect
    .poll(() => styleOf(button), { message: "the button's colours" })
    .toEqual({
      color: expected.color,
      border: sides(expected.border),
      opacity: expected.opacity ?? "1",
    });
// The dialog's text colour, which a button in use takes (COL-13's full)
const full = (page: Page) =>
  chooser(page).evaluate((dialog) => getComputedStyle(dialog).color);

// @spec("COL-43")
test.describe("COL-43, the chooser's buttons show a glyph and no words, in a 24 by 24 box, muted until in use", () => {
  for (const words of SEVEN) {
    const name = `${words} Code`;

    test(`${name}: one aria-hidden svg and no visible words`, async ({
      page,
    }) => {
      await start(page);
      const button = await lineButton(page, name);
      const svg = button.locator("svg");
      await expect(svg).toHaveCount(1);
      await expect(svg).toHaveAttribute("aria-hidden", "true");
      await expect(svg).toHaveAttribute("focusable", "false");
      // Each text node lies in an element clipped to at most 1 by 1 CSS px
      const sizes = await button.evaluate((element) => {
        const found: { width: number; height: number }[] = [];
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if ((node.textContent ?? "").trim() === "") continue;
          const { width, height } = (
            node.parentElement as Element
          ).getBoundingClientRect();
          found.push({ width, height });
        }
        return found;
      });
      for (const { width, height } of sizes) {
        expect(width, "a word is visible").toBeLessThanOrEqual(1);
        expect(height, "a word is visible").toBeLessThanOrEqual(1);
      }
    });

    test(`${name}: its title equals its accessible name`, async ({ page }) => {
      await start(page);
      // lineButton finds it by its role and name
      await expect(await lineButton(page, name)).toHaveAttribute("title", name);
    });

    test(`${name}: a box of 24 by 24 CSS px with its glyph centred`, async ({
      page,
    }) => {
      await start(page);
      const button = await lineButton(page, name);
      await expect(button.locator("svg")).toHaveCount(1);
      const [own, glyph] = await Promise.all([
        button.boundingBox(),
        button.locator("svg").boundingBox(),
      ]);
      if (own === null || glyph === null)
        throw new Error("could not check: no box");
      expect([own.width, own.height]).toEqual([24, 24]);
      expect(
        Math.abs(own.x + own.width / 2 - glyph.x - glyph.width / 2),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(own.y + own.height / 2 - glyph.y - glyph.height / 2),
      ).toBeLessThanOrEqual(1);
    });
  }

  for (const scheme of ["light", "dark"])
    for (const words of ["Move later", "Move to end"])
      test(`${words} Code, the pointer outside, the ${scheme} colour scheme: muted, at least 3:1 against the dialog, a transparent border`, async ({
        page,
      }) => {
        await start(page, scheme);
        const muted = await computed(page, EDGE);
        await expectStyle(await lineButton(page, `${words} Code`), {
          color: muted,
          border: TRANSPARENT,
        });
        const background = await chooser(page).evaluate(
          (dialog) => getComputedStyle(dialog).backgroundColor,
        );
        expect(contrast(muted, background)).toBeGreaterThanOrEqual(3);
      });

  test("More actions Code, open, the pointer outside: muted, the border the control border", async ({
    page,
  }) => {
    await start(page);
    const muted = await computed(page, EDGE);
    await expectStyle(await lineButton(page, "More actions Code"), {
      color: muted,
      border: muted,
    });
  });

  test("the pointer over Move later Code: full, the border the control border", async ({
    page,
  }) => {
    await start(page);
    expect(
      await canHover(page),
      "could not check: the device cannot hover",
    ).toBe(true);
    const button = await lineButton(page, "Move later Code");
    await button.hover();
    await expectStyle(button, {
      color: await full(page),
      border: await computed(page, EDGE),
    });
  });

  test("Tab moving focus to Move later Code: full, the border the control border", async ({
    page,
  }, testInfo) => {
    await start(page);
    const button = await lineButton(page, "Move later Code");
    await (await lineButton(page, "Move earlier Code")).focus();
    await page.keyboard.press(tabKey(testInfo.project.name));
    await expect(
      button,
      "could not check: Tab did not move focus to the button",
    ).toBeFocused();
    await expectStyle(button, {
      color: await full(page),
      border: await computed(page, EDGE),
    });
  });

  test.describe("a device that cannot hover", () => {
    test.use({ hasTouch: true });

    test("the pointer over Move later Code, focus on the dialog: muted", async ({
      page,
    }) => {
      await start(page);
      expect(
        await canHover(page),
        "could not check: the device can hover",
      ).toBe(false);
      const button = await lineButton(page, "Move later Code");
      await button.hover();
      await expect(
        chooser(page),
        "could not check: the dialog lost focus",
      ).toBeFocused();
      await expectStyle(button, {
        color: await computed(page, EDGE),
        border: TRANSPARENT,
      });
    });
  });

  test.describe("Code moved first, Move to start Code focused and aria-disabled", () => {
    const moveFirst = async (page: Page) => {
      await start(page);
      const first = await lineButton(page, "Move to start Code");
      await first.click();
      await expect(
        first,
        "could not check: Move to start Code is not aria-disabled",
      ).toHaveAttribute("aria-disabled", "true");
      await expect(
        first,
        "could not check: Move to start Code has no focus",
      ).toBeFocused();
      return first;
    };
    const disabled = async (page: Page) => ({
      color: await computed(page, "GrayText"),
      border: TRANSPARENT,
      opacity: "0.5",
    });

    test("the pointer over it: the disabled colour, opacity 0.5, a transparent border", async ({
      page,
    }) => {
      const first = await moveFirst(page);
      await first.hover();
      await expectStyle(first, await disabled(page));
    });

    test("Move earlier Code at rest: the same", async ({ page }) => {
      await moveFirst(page);
      const earlier = await lineButton(page, "Move earlier Code");
      await expect(earlier).toHaveAttribute("aria-disabled", "true");
      await expectStyle(earlier, await disabled(page));
    });
  });

  // Chromium only: the bundled engine's forced-colours emulation (A11Y-11's stated limits, as COL-13's row)
  test("forced colours, Code moved first, focus on the dialog: Move earlier Code is GrayText, Move later Code is not, every button has a border that is not transparent", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium",
      "Chromium's emulation only",
    );
    await start(page);
    await (await lineButton(page, "Move to start Code")).click();
    await expect(
      await lineButton(page, "Move earlier Code"),
      "could not check: Code did not move first",
    ).toHaveAttribute("aria-disabled", "true");
    await page.emulateMedia({ forcedColors: "active" });
    await expect(
      page.evaluate(() => matchMedia("(forced-colors: active)").matches),
      "could not check: forced colours is not on",
    ).resolves.toBe(true);
    await outside(page);
    const grey = await computed(page, "GrayText");
    await expect
      .poll(
        async () =>
          (await styleOf(await lineButton(page, "Move earlier Code"))).color,
      )
      .toBe(grey);
    expect(
      (await styleOf(await lineButton(page, "Move later Code"))).color,
    ).not.toBe(grey);
    for (const words of SEVEN)
      expect(
        (await styleOf(await lineButton(page, `${words} Code`))).border,
        `${words} Code has a transparent border`,
      ).not.toContain(TRANSPARENT);
  });

  test("--sdt-control-border set on the root element, focus on the dialog: Move later Code's colour is the token's value", async ({
    page,
  }) => {
    await start(page);
    await page.evaluate(() => {
      document.documentElement.style.setProperty(
        "--sdt-control-border",
        "rgb(1, 2, 3)",
      );
    });
    await expectStyle(await lineButton(page, "Move later Code"), {
      color: "rgb(1, 2, 3)",
      border: TRANSPARENT,
    });
  });
});
