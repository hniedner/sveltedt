// COL-43: the chooser's buttons show a glyph and no words, in a 24 by 24 box, muted until in use (spec/table.md
// section 12), against site/columns.html with `widths` `{}` and "More actions Code" pressed: Code's entry shows seven
// buttons. Focus "on the dialog" is the dialog itself (it has tabindex -1); the pointer "outside" is at the page's
// corner, which the rows assert lies outside the dialog.
import { expect, test, type Locator, type Page } from "./fixture.ts";
import {
  chooser,
  lineButton,
  openChooser,
  pressMore,
  set,
} from "./columns-page.ts";
import {
  BORDER,
  computed,
  contrast,
  MUTED,
  setMutedAndBorder,
} from "./colours.ts";
import { readOnce } from "./exempt.ts";
import { settled as frames, tabKey } from "./reads.ts";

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
  if (scheme !== undefined)
    await expect
      .poll(
        () =>
          page.evaluate(
            () => getComputedStyle(document.documentElement).colorScheme,
          ),
        { message: "could not check: the colour scheme did not apply" },
      )
      .toBe(scheme);
  await openChooser(page);
  await pressMore(page, "Code");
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
// The pointer is over the button: a row that expects its look at rest under the pointer reads it only then
const expectOver = (button: Locator) =>
  expect
    .poll(() => button.evaluate((element) => element.matches(":hover")), {
      message: "could not check: the pointer is not over the button",
    })
    .toBe(true);
const canHover = (page: Page) =>
  page.evaluate(() => matchMedia("(hover: hover)").matches);

// A button's colour, its four border colours, and its own and its glyph's opacity, as the page computes them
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
      opacity: [
        style.opacity,
        getComputedStyle(element.querySelector("svg") as Element).opacity,
      ],
    };
  });
const sides = (colour: string): string[] => Array<string>(4).fill(colour);
// The values retry until they hold: a state the press or the pointer set shows on the next frame
const expectStyle = async (
  button: Locator,
  expected: { color: string; border: string; opacity?: string }, // the glyph's
) => {
  const name = await button.getAttribute("title");
  await expect
    .poll(() => styleOf(button), { message: `${name ?? "a button"}'s colours` })
    .toEqual({
      color: expected.color,
      border: sides(expected.border),
      opacity: ["1", expected.opacity ?? "1"],
    });
};
// The dialog's text colour, which a button in use takes (COL-13's full)
const full = (page: Page) =>
  chooser(page).evaluate((dialog) => getComputedStyle(dialog).color);

// @spec("COL-43")
test.describe("COL-43, the chooser's buttons show a glyph and no words, in a 24 by 24 box, muted until in use", () => {
  // Each of Code's buttons as the page draws it, by its words and label (its hidden text, which is its name)
  const codeButtons = (page: Page) =>
    chooser(page).evaluate((dialog) =>
      [...dialog.querySelectorAll("button")].flatMap((button) => {
        const name = (button.textContent ?? "").replace(/\s+/g, " ").trim();
        if (!name.endsWith(" Code")) return [];
        const svgs = button.querySelectorAll("svg");
        const own = button.getBoundingClientRect();
        const glyph = svgs[0]?.getBoundingClientRect();
        // Each text node's element clipped to at most 1 by 1 CSS px: that size, and its overflow cut
        const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
        let wordsShow = false;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const parent = node.parentElement;
          if ((node.textContent ?? "").trim() === "" || !parent) continue;
          const at = parent.getBoundingClientRect();
          wordsShow ||=
            at.width > 1 ||
            at.height > 1 ||
            getComputedStyle(parent).overflow === "visible";
        }
        return [
          {
            name,
            glyph: [
              svgs.length,
              svgs[0]?.getAttribute("aria-hidden"),
              svgs[0]?.getAttribute("focusable"),
              wordsShow,
            ],
            box: [
              own.width,
              own.height,
              glyph !== undefined &&
                Math.abs(own.x + own.width / 2 - glyph.x - glyph.width / 2) <=
                  1 &&
                Math.abs(own.y + own.height / 2 - glyph.y - glyph.height / 2) <=
                  1,
            ],
          },
        ];
      }),
    );
  const NAMES = SEVEN.map((words) => `${words} Code`);

  test("each of Code's seven buttons: one aria-hidden svg and no visible words", async ({
    page,
  }) => {
    await start(page);
    await expect
      .poll(async () =>
        (await codeButtons(page)).map(({ name, glyph }) => [name, ...glyph]),
      )
      .toEqual(NAMES.map((name) => [name, 1, "true", "false", false]));
  });

  test("each of Code's seven buttons: a box of 24 by 24 CSS px with its glyph centred", async ({
    page,
  }) => {
    await start(page);
    await expect
      .poll(async () =>
        (await codeButtons(page)).map(({ name, box }) => [name, ...box]),
      )
      .toEqual(NAMES.map((name) => [name, 24, 24, true]));
  });

  test("each of Code's seven buttons: its title equals its accessible name", async ({
    page,
  }) => {
    await start(page);
    for (const name of NAMES) {
      // lineButton finds it by its role and name
      const button = await lineButton(page, name);
      await expect(button, name).toHaveAttribute("title", name);
    }
  });

  for (const scheme of ["light", "dark"])
    test(`Move later Code, Move to end Code and the closed More actions Name, the pointer outside, the ${scheme} colour scheme: muted, at least 3:1 against the dialog, a transparent border`, async ({
      page,
    }) => {
      await start(page, scheme);
      const muted = await computed(page, EDGE);
      // And a closed "More actions", Name's
      for (const name of [
        "Move later Code",
        "Move to end Code",
        "More actions Name",
      ])
        await expectStyle(await lineButton(page, name), {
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
    await expect(
      canHover(page),
      "could not check: the device cannot hover",
    ).resolves.toBe(true);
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
      await expect(
        canHover(page),
        "could not check: the device can hover",
      ).resolves.toBe(false);
      const button = await lineButton(page, "Move later Code");
      await button.hover();
      await expectOver(button);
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

    test("the pointer over it: the disabled colour, opacity 0.5, a transparent border; Move earlier Code at rest the same", async ({
      page,
    }) => {
      const first = await moveFirst(page);
      await first.hover();
      await expectOver(first);
      await expectStyle(first, await disabled(page));
      const earlier = await lineButton(page, "Move earlier Code");
      await expect(earlier).toHaveAttribute("aria-disabled", "true");
      await expectStyle(earlier, await disabled(page));
    });
  });

  // Chromium only: the bundled engine's forced-colours emulation (A11Y-11's stated limits, as COL-13's row)
  test("forced colours, Code moved first, focus on the dialog: Move earlier Code is GrayText, Move later Code is not, every button has a border that is not transparent", async ({
    page,
  }, testInfo) => {
    // Chromium's emulation only (A11Y-11's stated limits)
    if (testInfo.project.name !== "chromium") return;
    await start(page);
    const toStart = await lineButton(page, "Move to start Code");
    await toStart.click();
    const earlier = await lineButton(page, "Move earlier Code");
    await expect(
      earlier,
      "could not check: Code did not move first",
    ).toHaveAttribute("aria-disabled", "true");
    await page.emulateMedia({ forcedColors: "active" });
    await expect(
      page.evaluate(() => matchMedia("(forced-colors: active)").matches),
      "could not check: forced colours is not on",
    ).resolves.toBe(true);
    await outside(page);
    const grey = await computed(page, "GrayText");
    await expect.poll(async () => (await styleOf(earlier)).color).toBe(grey);
    // Move earlier Code's GrayText shows the forced colours applied; the rest is read once, two frames later, so a
    // late change would be there too (a poll would pass at its first read)
    const later = await lineButton(page, "Move later Code");
    await frames(page);
    await expect(
      readOnce(async () => (await styleOf(later)).color),
    ).resolves.not.toBe(grey);
    for (const words of SEVEN) {
      const button = await lineButton(page, `${words} Code`);
      await expect(
        readOnce(async () => (await styleOf(button)).border),
        `${words} Code has a transparent border`,
      ).resolves.not.toContain(TRANSPARENT);
    }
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

  test("--sdt-control-muted and another colour as --sdt-control-border set on the root element, focus on the dialog: Move later Code's colour is --sdt-control-muted's value, More actions Code's border and Move later Code's under the pointer --sdt-control-border's", async ({
    page,
  }) => {
    await start(page);
    await setMutedAndBorder(page);
    await expectStyle(await lineButton(page, "More actions Code"), {
      color: MUTED,
      border: BORDER,
    });
    const later = await lineButton(page, "Move later Code");
    await expectStyle(later, { color: MUTED, border: TRANSPARENT });
    await later.hover();
    await expectStyle(later, { color: await full(page), border: BORDER });
  });
});
