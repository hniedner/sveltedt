// A printable key other than Space acts only in a focused text field (spec/table.md A11Y-43), on site/full.html: the
// second fixed list with every feature on, whose page logs each callback it passes in window.__calls. A text filter
// on Name is applied first, so a badge shows.
import { expect, test, type Locator, type Page } from "./fixture.ts";
import { settled } from "./reads.ts";

const KEYS = ["s", "1", "?"] as const;

// Everything a key could change: the callbacks called, the window's and the region's scroll, where focus is, the
// target's own state and the rows shown
const read = (page: Page, target: Locator) =>
  target.evaluate((element) => {
    const region = element.ownerDocument.querySelector('[role="region"]');
    return {
      calls: [...(window as unknown as { __calls: string[] }).__calls],
      scroll: [
        window.scrollX,
        window.scrollY,
        region?.scrollLeft,
        region?.scrollTop,
      ],
      focused: document.activeElement === element,
      state: [
        "aria-sort",
        "aria-current",
        "aria-checked",
        "aria-expanded",
        "aria-valuenow",
      ].map((name) => element.closest(`[${name}]`)?.getAttribute(name) ?? null),
      checked: element instanceof HTMLInputElement ? element.checked : null,
      rows: element.ownerDocument.querySelector("tbody")?.textContent ?? "",
    };
  });

async function start(page: Page) {
  await page.goto("/full.html");
  await page.getByRole("button", { name: "Filter Name", exact: true }).click();
  await page.getByLabel("Filter Name text").fill("a");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: /^Clear filter Name/ }),
    "could not check: no badge",
  ).toHaveCount(1);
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
        .getByRole("button")
        .last(),
  },
  {
    name: "a row box",
    find: (page) => page.getByRole("checkbox").nth(1),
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
      if (narrow) await page.setViewportSize({ width: 400, height: 800 });
      await start(page);
      const target = find(page);
      await expect(target, `could not check: no ${name}`).toHaveCount(1);
      await target.focus();
      await expect(target).toBeFocused();
      const before = await read(page, target);
      for (const key of KEYS) {
        await page.keyboard.press(key);
        await settled(page);
        expect(await read(page, target), `after "${key}"`).toEqual(before);
      }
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
      for (const key of KEYS) await page.keyboard.press(key);
      await expect(input).toHaveValue(`${held}s1?`);
    });

  test("Space on a sort button acts once, as a press does", async ({
    page,
  }) => {
    await start(page);
    const button = page.getByRole("button", { name: "Date", exact: true });
    await button.focus();
    const before = (await read(page, button)).calls.length;
    await page.keyboard.press(" ");
    await expect(
      page.getByRole("columnheader", { name: "Date" }),
    ).toHaveAttribute("aria-sort", "ascending");
    await settled(page);
    expect((await read(page, button)).calls.slice(before)).toEqual(["onsort"]);
  });
});
