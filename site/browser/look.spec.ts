// THEME-59, THEME-60 and PAGE-42: the default look of the table, the line above it and the pager's line (PRD-T17),
// measured on both host pages of THEME-10 (spec/table.md sections 6 and 8).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { channels, computed, contrast, EDGE } from "./colours.ts";
import { readOnce } from "./exempt.ts";
import { settled } from "./reads.ts";

const HOSTS = ["none", "bootstrap"];
const HEADER_RULE = "color-mix(in srgb, CanvasText 30%, Canvas)";
const DIVIDER = "color-mix(in srgb, CanvasText 15%, Canvas)";
const FILL = "color-mix(in srgb, CanvasText 5%, Canvas)";

test.use({ viewport: { width: 1024, height: 768 } });

const borderBelow = (locator: Locator) =>
  locator.evaluateAll((elements) =>
    elements.map((element) => getComputedStyle(element).borderBottomColor),
  );

// @spec("THEME-59")
test.describe("THEME-59", () => {
  for (const host of HOSTS)
    for (const scheme of ["light", "dark"]) {
      test(`on the ${host} host, ${scheme}: the table fills its region, and the header's and the last row's rule are stronger than the divider`, async ({
        page,
      }) => {
        await page.goto(`/host-${host}.html?rows=2`);
        await page.evaluate((value) => {
          document.documentElement.style.colorScheme = value;
        }, scheme);
        const region = page.getByRole("region", { name: "Orders table" });
        const table = page.getByRole("table", { name: "Orders" });
        await expect(table).toBeAttached();
        const width = await table.evaluate(
          (element) => element.getBoundingClientRect().width,
        );
        const regionWidth = await region.evaluate(
          (element) => element.clientWidth,
        );
        // The region is the root's width at 1024 px, so a table at its content width would be far narrower
        expect(regionWidth).toBeGreaterThan(900);
        expect(Math.abs(width - regionWidth)).toBeLessThanOrEqual(1);
        const rule = await computed(page, HEADER_RULE);
        const divider = await computed(page, DIVIDER);
        const canvas = await computed(page, "Canvas");
        // The scheme took effect: the surface is white in the light scheme and far from white in the dark one
        const white = contrast(canvas, await computed(page, "white"));
        if (scheme === "light") expect(white).toBe(1);
        else expect(white).toBeGreaterThan(10);
        // The two mixes and the surface are three colours, so each row below can fail
        expect(new Set([rule, divider, canvas]).size).toBe(3);
        const header = await borderBelow(table.locator("th"));
        expect(header).toEqual([rule, rule]);
        const rows = table.locator("tbody tr");
        const first = await borderBelow(rows.nth(0).locator("td"));
        expect(first).toEqual([divider, divider]);
        await expect
          .poll(() => borderBelow(rows.nth(1).locator("td")))
          .toEqual([rule, rule]);
        // The table's own rules, as measured
        expect(contrast(header[0], canvas)).toBeGreaterThan(
          contrast(first[0], canvas),
        );
        // The tokens, set on the root element, paint the rules
        await page.evaluate(() => {
          const root = document.documentElement.style;
          root.setProperty("--sdt-header-border", "rgb(1, 2, 3)");
          root.setProperty("--sdt-border", "rgb(4, 5, 6)");
        });
        await expect
          .poll(() => borderBelow(table.locator("th")))
          .toEqual(["rgb(1, 2, 3)", "rgb(1, 2, 3)"]);
        await expect
          .poll(() => borderBelow(table.locator("td")))
          .toEqual([
            "rgb(4, 5, 6)",
            "rgb(4, 5, 6)",
            "rgb(1, 2, 3)",
            "rgb(1, 2, 3)",
          ]);
      });
    }
  test("the sticky page with selection and child rows: every header cell, the box and details columns' included, has the header's rule below it", async ({
    page,
  }) => {
    await page.goto("/sticky.html?select&detail");
    const heads = page.getByRole("table").locator("thead th");
    await expect(heads).toHaveCount(5);
    const rule = await computed(page, HEADER_RULE);
    await expect.poll(() => borderBelow(heads)).toEqual(Array(5).fill(rule));
  });
  for (const host of HOSTS) {
    test(`on the ${host} host: the empty message's cell has the header's rule below it`, async ({
      page,
    }) => {
      await page.goto(`/host-${host}.html?rows=0`);
      const cell = page.getByRole("table", { name: "Orders" }).locator("td");
      await expect(cell).toHaveCount(1);
      const rule = await computed(page, HEADER_RULE);
      await expect.poll(() => borderBelow(cell)).toEqual([rule]);
    });
    test(`on the ${host} host: the one row of a one-row table has the header's rule below it`, async ({
      page,
    }) => {
      await page.goto(`/host-${host}.html?rows=1`);
      const cells = page.getByRole("table", { name: "Orders" }).locator("td");
      await expect(cells).toHaveCount(2);
      const rule = await computed(page, HEADER_RULE);
      await expect.poll(() => borderBelow(cells)).toEqual([rule, rule]);
    });
    test(`on the ${host} host: a table wider than its region still scrolls it`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(`/host-${host}.html?wide`);
      const region = page.getByRole("region", { name: "Orders table" });
      await expect(region.getByRole("columnheader")).toHaveCount(12);
      const [scroll, client] = await region.evaluate((element) => [
        element.scrollWidth,
        element.clientWidth,
      ]);
      expect(scroll).toBeGreaterThan(client);
    });
  }
});

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const boxOf = (locator: Locator): Promise<Box> =>
  locator.evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { left, right, top, bottom };
  });
const near = (a: number, b: number) =>
  expect(Math.abs(a - b), `${a} is within 1 px of ${b}`).toBeLessThanOrEqual(1);
const centre = (box: Box) => (box.top + box.bottom) / 2;
// The lines a list of boxes takes, top to bottom: a box starts a new line where it starts below the bottom of every
// box before it (within 1 px); each line as its top and bottom
function lines(boxes: Box[]): { top: number; bottom: number }[] {
  const found: { top: number; bottom: number }[] = [];
  for (const box of [...boxes].sort((a, b) => a.top - b.top)) {
    const last = found.at(-1);
    if (last && box.top < last.bottom - 1)
      last.bottom = Math.max(last.bottom, box.bottom);
    else found.push({ top: box.top, bottom: box.bottom });
  }
  return found;
}
// More than one line, each at least `gap` px below the one before (within 1 px)
function expectWrapped(boxes: Box[], gap: number) {
  const found = lines(boxes);
  expect(found.length).toBeGreaterThan(1);
  for (let n = 1; n < found.length; n += 1)
    expect(found[n].top).toBeGreaterThanOrEqual(found[n - 1].bottom + gap - 1);
}

// The table's controls of the line above it, in document order
const controls = (page: Page): Promise<Box[]> =>
  Promise.all(
    [
      // The search field's element, which holds its label and field
      page.getByRole("searchbox", { name: "Search" }).locator(".."),
      page.getByRole("button", { name: /^Clear filter Id/ }),
      page.getByRole("button", { name: /^Clear filter Name/ }),
      page.getByRole("button", { name: "Clear column filters" }),
      page.getByRole("button", { name: "Reset table" }),
    ].map(boxOf),
  );
// The application's items and the controls of the line above the table, in document order
async function lineItems(page: Page): Promise<Box[]> {
  const items = [
    page.getByRole("button", { name: "Export" }),
    page.getByRole("link", { name: "Help" }),
    page.getByText("Hint", { exact: true }),
    // The label "Size", which holds the select
    page.getByRole("combobox").locator(".."),
    page.getByRole("textbox", { name: "Note" }),
  ].map(boxOf);
  return [...(await Promise.all(items)), ...(await controls(page))];
}
// The smallest font size, in px, of the line's items
const smallestFont = (page: Page) =>
  page
    .getByRole("region", { name: "Orders table" })
    .locator("..")
    .evaluate((root) =>
      Math.min(
        ...[...root.children]
          .filter((child) =>
            child.matches("button, a, span, label, input, .sdt-search"),
          )
          .map((child) => parseFloat(getComputedStyle(child).fontSize)),
      ),
    );
// PageSize's label, which holds its select
const sizeLabel = (page: Page) =>
  page.getByRole("combobox", { name: "rows per page" }).locator("..");
// The table's root: the element that holds the region
const rootOf = (page: Page) =>
  page.getByRole("region", { name: "Orders table" }).locator("..");

// @spec("THEME-60")
test.describe("THEME-60", () => {
  for (const host of HOSTS) {
    test(`on the ${host} host at 1440 px: the controls and the application's items share one line at its end, the heading and the region a line each`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 768 });
      await page.goto(`/host-${host}.html?controls&snippets`);
      const root = await boxOf(rootOf(page));
      const items = await lineItems(page);
      for (const item of items) near(centre(item), centre(items[0]));
      for (let n = 1; n < items.length; n += 1)
        near(items[n].left, items[n - 1].right + 16);
      near(items[items.length - 1].right, root.right);
      const heading = await boxOf(
        page.getByRole("heading", { name: "Orders" }),
      );
      near(heading.left, root.left);
      near(heading.right, root.right);
      expect(heading.bottom).toBeLessThanOrEqual(
        Math.min(...items.map((item) => item.top)) + 1,
      );
      const region = await boxOf(
        page.getByRole("region", { name: "Orders table" }),
      );
      expect(region.top).toBeGreaterThanOrEqual(
        Math.max(...items.map((item) => item.bottom)) + 6 - 1,
      );
      near(region.left, root.left);
      near(region.right, root.right);
    });
    test(`on the ${host} host at 320 px: the line wraps and nothing passes the root's end`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(`/host-${host}.html?controls&snippets`);
      const root = rootOf(page);
      const end = (await boxOf(root)).right;
      const items = await lineItems(page);
      // 0.375em above and below each item, of its own font: an engine's own font for an application's control
      expectWrapped(items, 0.75 * (await smallestFont(page)));
      for (const item of items) expect(item.right).toBeLessThanOrEqual(end + 1);
      const [scroll, client] = await root.evaluate((element) => [
        element.scrollWidth,
        element.clientWidth,
      ]);
      expect(scroll).toBeLessThanOrEqual(client + 1);
    });
    test(`on the ${host} host at 1440 px: PageSize in actions starts the line, the controls still end it`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 768 });
      await page.goto(`/host-${host}.html?controls&size`);
      const root = await boxOf(rootOf(page));
      const size = await boxOf(sizeLabel(page));
      const items = await controls(page);
      for (const item of items) near(centre(item), centre(size));
      near(size.left, root.left);
      expect(items[0].left).toBeGreaterThan(size.right + 16);
      for (let n = 1; n < items.length; n += 1)
        near(items[n].left, items[n - 1].right + 16);
      near(items[items.length - 1].right, root.right);
    });
    test(`on the ${host} host at 320 px: PageSize in actions starts the first line, and nothing passes the root's end`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(`/host-${host}.html?controls&size`);
      const root = rootOf(page);
      const box = await boxOf(root);
      const size = await boxOf(sizeLabel(page));
      const items = [size, ...(await controls(page))];
      expect(lines(items).length).toBeGreaterThan(1);
      near(size.left, box.left);
      for (const item of items)
        expect(item.right).toBeLessThanOrEqual(box.right + 1);
      const [scroll, client] = await root.evaluate((element) => [
        element.scrollWidth,
        element.clientWidth,
      ]);
      expect(scroll).toBeLessThanOrEqual(client + 1);
    });
    test(`on the ${host} host: "Try again" sits at the end of its line, below the region`, async ({
      page,
    }) => {
      await page.goto(`/host-${host}.html?failed`);
      const retry = await boxOf(
        page.getByRole("button", { name: "Try again" }),
      );
      const region = await boxOf(
        page.getByRole("region", { name: "Orders table" }),
      );
      near(retry.right, (await boxOf(rootOf(page))).right);
      expect(retry.top).toBeGreaterThanOrEqual(region.bottom + 12 - 1);
    });
  }
});

// The pager's parts in document order: the page-size select's label, the information line and the seven buttons
const pagerParts = (page: Page) =>
  page
    .getByRole("navigation", { name: "Pages" })
    .locator(":scope > *")
    .evaluateAll((elements) =>
      elements.map((element) => {
        const { left, right, top, bottom } = element.getBoundingClientRect();
        return { left, right, top, bottom };
      }),
    );
// Whether each element's border shows: wider than 0 and not fully transparent
const visible = async (locator: Locator) =>
  (
    await locator.evaluateAll((elements) =>
      elements.map((element) => {
        const style = getComputedStyle(element);
        return [style.borderTopWidth, style.borderTopColor];
      }),
    )
  ).map(([width, colour]) => width !== "0px" && channels(colour)[3] > 0);

// @spec("PAGE-42")
test.describe("PAGE-42", () => {
  for (const host of HOSTS) {
    test(`on the ${host} host at 1024 px: the information at the start, the buttons at the end, only the current page bordered`, async ({
      page,
    }) => {
      await page.goto(`/host-${host}.html?pager`);
      const pager = page.getByRole("navigation", { name: "Pages" });
      const nav = await boxOf(pager);
      const parts = await pagerParts(page);
      // The label, the information line, first, previous, pages 1 to 3, next, last
      expect(parts).toHaveLength(9);
      for (const part of parts) near(centre(part), centre(parts[0]));
      near(parts[0].left, nav.left);
      // 0.75em after the label, and the 2 px gap
      near(parts[1].left, parts[0].right + 14);
      near(parts[8].right, nav.right);
      const buttons = parts.slice(2);
      for (let n = 1; n < buttons.length; n += 1)
        near(buttons[n].left, buttons[n - 1].right + 2);
      for (const button of buttons)
        expect(button.right - button.left).toBeGreaterThanOrEqual(40 - 0.5);
      const all = pager.getByRole("button");
      await expect
        .poll(() => visible(all))
        .toEqual([false, false, true, false, false, false, false]);
      const current = pager.getByRole("button", { name: "Page 1" });
      const colours = [
        await computed(page, EDGE),
        await computed(page, FILL),
        await computed(page, "CanvasText"),
      ];
      await expect
        .poll(() =>
          current.evaluate((element) => {
            const style = getComputedStyle(element);
            return [style.borderTopColor, style.backgroundColor, style.color];
          }),
        )
        .toEqual(colours);
      const second = pager.getByRole("button", { name: "Page 2" });
      await second.hover();
      await expect
        .poll(() =>
          second.evaluate(
            (element) => getComputedStyle(element).borderTopColor,
          ),
        )
        .toBe(colours[0]);
      // A button that cannot act gains no border under the pointer
      const firstPage = pager.getByRole("button", { name: "First page" });
      await firstPage.hover();
      await settled(page);
      await expect(readOnce(() => visible(firstPage))).resolves.toEqual([
        false,
      ]);
    });
    test(`on the ${host} host under forced colours: the current page's text is underlined and no other button's`, async ({
      page,
    }, testInfo) => {
      // Chromium's emulation alone (A11Y-11's stated limits)
      if (testInfo.project.name !== "chromium") return;
      await page.emulateMedia({ forcedColors: "active" });
      await page.goto(`/host-${host}.html?pager`);
      await expect(
        page.evaluate(() => matchMedia("(forced-colors: active)").matches),
        "could not check: forced colours is not on",
      ).resolves.toBe(true);
      const pager = page.getByRole("navigation", { name: "Pages" });
      const lines = () =>
        pager
          .getByRole("button")
          .evaluateAll((buttons) =>
            buttons.map(
              (button) => getComputedStyle(button).textDecorationLine,
            ),
          );
      // First page, previous, pages 1 to 3, next, last: the current page is the third button
      await expect
        .poll(lines)
        .toEqual(["none", "none", "underline", "none", "none", "none", "none"]);
    });
    test(`on the ${host} host at 320 px: the pager's line wraps and does not overflow`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(`/host-${host}.html?pager`);
      const pager = page.getByRole("navigation", { name: "Pages" });
      await expect(pager).toBeVisible();
      expectWrapped(await pagerParts(page), 12);
      const [scroll, client] = await pager.evaluate((element) => [
        element.scrollWidth,
        element.clientWidth,
      ]);
      expect(scroll).toBeLessThanOrEqual(client + 1);
    });
  }
  // A touch context matches (hover: none) in each engine
  test.describe("on a device without hover", () => {
    test.use({ hasTouch: true });
    for (const host of HOSTS) {
      test(`on the ${host} host: the pointer over page 2 leaves its border hidden`, async ({
        page,
      }) => {
        await page.goto(`/host-${host}.html?pager`);
        // An environment read: the context's touch device has no hover for the test's whole run
        await expect(
          page.evaluate(() => matchMedia("(hover: none)").matches),
        ).resolves.toBe(true);
        const second = page
          .getByRole("navigation", { name: "Pages" })
          .getByRole("button", { name: "Page 2" });
        await second.hover();
        await expect
          .poll(() => second.evaluate((element) => element.matches(":hover")))
          .toBe(true);
        await settled(page);
        await expect(readOnce(() => visible(second))).resolves.toEqual([false]);
      });
    }
  });
});
