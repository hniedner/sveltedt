// COL-48, the separator's mark (spec/table.md) against site/columns.html with `widths` `{}`: the separator's `::before`,
// whose `border-inline-end-color` is the mark's colour; muted until its header cell is under the pointer (on a device
// that can hover) or it has focus. "Full" is the header cell's `color`, "muted" the controls' muted colour of SORT-29.
import { expect, test, type Page } from "./fixture.ts";
import { headerOf, set } from "./columns-page.ts";
import { computed, contrast } from "./colours.ts";
import { tabKey } from "./reads.ts";

const EDGE = "color-mix(in srgb, CanvasText 55%, Canvas)";
const separator = (page: Page, label: string) =>
  page.getByRole("separator", { name: `${label} width`, exact: true });

// The page with its separators and the pointer outside the table
async function start(page: Page) {
  await page.goto("/columns.html");
  await set(page, { columnState: { hidden: [], widths: {} } });
  await expect(
    separator(page, "Name"),
    "could not check: no separator on Name",
  ).toHaveCount(1);
  await page.mouse.move(0, 0);
}
const markOf = (page: Page, label: string) =>
  separator(page, label).evaluate((element) => ({
    mark: getComputedStyle(element, "::before").borderInlineEndColor,
    header: getComputedStyle(element.closest("th") as Element).color,
  }));
const expectMark = (page: Page, label: string, colour: string) =>
  expect
    .poll(async () => (await markOf(page, label)).mark, {
      message: `${label}'s mark`,
    })
    .toBe(colour);
const expectFull = (page: Page, label: string) =>
  expect
    .poll(
      async () => {
        const found = await markOf(page, label);
        return found.mark === found.header;
      },
      { message: `${label}'s mark is full` },
    )
    .toBe(true);
const canHover = (page: Page) =>
  page.evaluate(() => matchMedia("(hover: hover)").matches);
const overLabel = (page: Page, label: string) =>
  headerOf(page, label).getByRole("button").first().hover();

// @spec("COL-48")
test.describe("COL-48, the separator's mark is muted, at 3:1 against the header, until its cell is under the pointer or it has focus", () => {
  for (const scheme of ["light", "dark"])
    test(`the pointer outside the table, the ${scheme} colour scheme: Name width's mark is muted, at least 3:1 against the header`, async ({
      page,
    }) => {
      await start(page);
      await page.evaluate((value) => {
        document.documentElement.style.colorScheme = value;
      }, scheme);
      const muted = await computed(page, EDGE);
      await expectMark(page, "Name", muted);
      // The first opaque background from the header cell up; the canvas where none is
      const header = await headerOf(page, "Name").evaluate((cell) => {
        for (let at: Element | null = cell; at; at = at.parentElement) {
          const background = getComputedStyle(at).backgroundColor;
          if (!/(rgba\(.*, 0\)|transparent)$/.test(background))
            return background;
        }
        return null;
      });
      expect(
        contrast(muted, header ?? (await computed(page, "Canvas"))),
      ).toBeGreaterThanOrEqual(3);
    });

  test("the pointer over Name's label: Name width's mark is full, Code width's muted", async ({
    page,
  }) => {
    await start(page);
    expect(
      await canHover(page),
      "could not check: the device cannot hover",
    ).toBe(true);
    await overLabel(page, "Name");
    await expectFull(page, "Name");
    await expectMark(page, "Code", await computed(page, EDGE));
  });

  test("Tab moving focus to Name width, the pointer outside the table: its mark is full", async ({
    page,
    browserName,
  }) => {
    await start(page);
    await page.getByRole("button", { name: "Filter Name" }).focus();
    await page.keyboard.press(tabKey(browserName));
    await expect(
      separator(page, "Name"),
      "could not check: Name width has no focus",
    ).toBeFocused();
    await expectFull(page, "Name");
  });

  test.describe("a device that cannot hover", () => {
    test.use({ hasTouch: true });

    test("the pointer over Name's label: Name width's mark is muted", async ({
      page,
    }) => {
      await start(page);
      expect(
        await canHover(page),
        "could not check: the device can hover",
      ).toBe(false);
      await overLabel(page, "Name");
      await expectMark(page, "Name", await computed(page, EDGE));
    });
  });

  test("--sdt-control-border set on the root element: the mark's colour is the token's value", async ({
    page,
  }) => {
    await start(page);
    await page.evaluate(() => {
      document.documentElement.style.setProperty(
        "--sdt-control-border",
        "rgb(1, 2, 3)",
      );
    });
    await expectMark(page, "Name", "rgb(1, 2, 3)");
  });

  test("--sdt-control-muted and another colour as --sdt-control-border set on the root element: the mark's colour is --sdt-control-muted's value", async ({
    page,
  }) => {
    await start(page);
    await page.evaluate(() => {
      const root = document.documentElement.style;
      root.setProperty("--sdt-control-muted", "rgb(1, 2, 3)");
      root.setProperty("--sdt-control-border", "rgb(4, 5, 6)");
    });
    await expectMark(page, "Name", "rgb(1, 2, 3)");
  });
});
