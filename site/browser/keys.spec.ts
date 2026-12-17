// A printable key other than Space acts only in a focused text field (spec/table.md A11Y-43), on site/full.html: the
// second fixed list with every feature on, whose page logs each callback it passes in window.__calls. A text filter
// on Name is applied first, so a badge shows.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readOnce, waitForLateEffect } from "./exempt.ts";
import { settled } from "./reads.ts";

const KEYS = ["s", "1", "?"] as const;

// Everything a key could change, page-wide: the callbacks called, the window's and the region's scroll, where focus
// is, the visible text, the open dialogs and expanded controls, every sort, current-page and width state, and the
// target's own checked state
const read = (target: Locator) =>
  target.evaluate((element) => {
    const region = document.querySelector('[role="region"]');
    const states = (name: string) =>
      [...document.querySelectorAll(`[${name}]`)].map(
        (node) => `${node.tagName}:${node.getAttribute(name)}`,
      );
    return {
      calls: [...(window as unknown as { __calls: string[] }).__calls],
      scroll: [
        window.scrollX,
        window.scrollY,
        region?.scrollLeft,
        region?.scrollTop,
      ],
      focused: document.activeElement === element,
      text: document.body.innerText,
      open: [...document.querySelectorAll('[role="dialog"]')].filter((node) =>
        node.checkVisibility(),
      ).length,
      expanded: states("aria-expanded"),
      sort: states("aria-sort"),
      current: states("aria-current"),
      widths: states("aria-valuenow"),
      checked: element instanceof HTMLInputElement ? element.checked : null,
    };
  });

// Three rows a page, so the pager's "Next page" can act
async function start(page: Page) {
  await page.goto("/full.html?pageSize=3");
  await page.getByRole("button", { name: "Filter Name", exact: true }).click();
  await page.getByLabel("Filter Name text").fill("a");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: /^Clear filter Name/ }),
    "could not check: no badge",
  ).toHaveCount(1);
  // The filter empties the live count for A11Y-05's 400 ms (in the update that shows the badge): wait for the pager's
  // line it then says (A11Y-53), so the first reading is the settled page
  await expect(page.locator('[aria-live="polite"]:not([role])')).toHaveText(
    /^Showing .+ of .+ rows?/,
  );
  await settled(page);
}

// The region is a Tab stop only while it scrolls sideways (A11Y-12), so its row runs 400 px wide
const targets: {
  name: string;
  find: (page: Page) => Locator;
  narrow?: true;
}[] = [
  {
    name: "a sort button",
    find: (page) => page.getByRole("button", { name: "Date", exact: true }),
  },
  {
    name: "a pager button",
    find: (page) =>
      page
        .getByRole("navigation", { name: "Trees pages" })
        .getByRole("button", { name: "Next page", exact: true }),
  },
  {
    name: "a row box",
    find: (page) => page.getByRole("checkbox", { name: /^Select r/ }).first(),
  },
  {
    name: "a details button",
    find: (page) => page.getByRole("button", { name: /^Details for / }).first(),
  },
  {
    name: "a badge",
    find: (page) => page.getByRole("button", { name: /^Clear filter Name/ }),
  },
  {
    name: "the region",
    find: (page) => page.getByRole("region", { name: "Trees table" }),
    narrow: true,
  },
  {
    name: "a separator",
    find: (page) => page.getByRole("separator", { name: "Code width" }),
  },
];

// @spec("A11Y-43")
test.describe("A11Y-43, a printable key other than Space acts only in a focused text field", () => {
  for (const { name, find, narrow } of targets)
    test(`${name}: "s", "1" and "?" call nothing, scroll nothing, change nothing`, async ({
      page,
    }) => {
      // 300 px high, so the page scrolls and a key's scroll can show
      await page.setViewportSize({ width: narrow ? 400 : 1280, height: 300 });
      await start(page);
      const target = find(page);
      await expect(target, `could not check: no ${name}`).toBeVisible();
      await expect(
        target,
        `could not check: ${name} cannot act`,
      ).not.toHaveAttribute("aria-disabled", "true");
      // From the top of the page, focused without scrolling, so a key's scroll either way shows
      await page.evaluate(() => window.scrollTo(0, 0));
      await target.evaluate((element: HTMLElement) =>
        element.focus({ preventScroll: true }),
      );
      await expect(target).toBeFocused();
      const before = await read(target);
      for (const key of KEYS) {
        await page.keyboard.press(key);
        await settled(page);
        await expect(
          readOnce(() => read(target)),
          `after "${key}"`,
        ).resolves.toEqual(before);
      }
      // A late effect (a timer, a smooth scroll) of the last key
      await waitForLateEffect(page, 500);
      await expect(
        readOnce(() => read(target)),
        "500 ms after the keys",
      ).resolves.toEqual(before);
    });

  for (const field of [
    {
      name: '"Filter Name text"',
      find: async (page: Page) => {
        await page
          .getByRole("button", { name: "Filter Name", exact: true })
          .click();
        return page.getByLabel("Filter Name text");
      },
    },
    {
      name: "the search field",
      find: (page: Page) =>
        Promise.resolve(
          page.getByRole("searchbox", { name: "Search", exact: true }),
        ),
    },
  ])
    test(`${field.name}: "s", "1" and "?" are typed into the field`, async ({
      page,
    }) => {
      await start(page);
      const input = await field.find(page);
      await input.focus();
      const held = await input.inputValue();
      await page.keyboard.press("End");
      for (const key of KEYS) await page.keyboard.press(key);
      await expect(input).toHaveValue(`${held}s1?`);
    });

  test("Space on a sort button acts once, as a press does", async ({
    page,
  }) => {
    await start(page);
    const button = page.getByRole("button", { name: "Date", exact: true });
    await button.focus();
    const before = (await read(button)).calls.length;
    await page.keyboard.press(" ");
    await expect(
      page.getByRole("columnheader", { name: "Date" }),
    ).toHaveAttribute("aria-sort", "ascending");
    await settled(page);
    await waitForLateEffect(page, 500);
    await expect(
      readOnce(async () => (await read(button)).calls.slice(before)),
    ).resolves.toEqual(["onsort"]);
  });
});
