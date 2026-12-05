// THEME-59, THEME-60 and PAGE-42: the default look of the table, the line above it and the pager's line (PRD-T17),
// measured on both host pages of THEME-10 (spec/table.md sections 6 and 8).
import { expect, test, type Locator, type Page } from "@playwright/test";

const HOSTS = ["none", "bootstrap"];
const HEADER_RULE = "color-mix(in srgb, CanvasText 30%, Canvas)";
const DIVIDER = "color-mix(in srgb, CanvasText 15%, Canvas)";
const EDGE = "color-mix(in srgb, CanvasText 55%, Canvas)";
const FILL = "color-mix(in srgb, CanvasText 5%, Canvas)";

test.use({ viewport: { width: 1024, height: 768 } });

// A colour as the page computes it: the value of an element the test gives the colour through the CSSOM (the site's
// CSP refuses a style attribute but allows the CSSOM), as THEME-52 computes a system colour
const computed = (page: Page, colour: string) =>
  page.evaluate((value) => {
    const element = document.createElement("div");
    element.style.color = value;
    document.body.append(element);
    const result = getComputedStyle(element).color;
    element.remove();
    return result;
  }, colour);

// The channels of a computed colour, 0 to 1, as the engines write it: rgb()/rgba() or color(srgb ...)
function channels(colour: string): number[] {
  const rgb = /^rgba?\(([^)]*)\)$/.exec(colour);
  if (rgb) {
    const [r, g, b, a = "1"] = rgb[1].split(/[\s,/]+/).filter(Boolean);
    return [...[r, g, b].map((v) => Number(v) / 255), Number(a)];
  }
  const srgb = /^color\(srgb ([^)]*)\)$/.exec(colour);
  if (!srgb) throw new Error(`unread colour ${colour}`);
  const [r, g, b, a = "1"] = srgb[1].split(/[\s/]+/).filter(Boolean);
  return [r, g, b, a].map(Number);
}
// WCAG 2's contrast ratio of two opaque colours
function contrast(one: string, two: string): number {
  const luminance = (colour: string) => {
    const [r, g, b, a] = channels(colour);
    expect(a, `${colour} is opaque`).toBe(1);
    const linear = (v: number) =>
      v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  };
  const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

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
        // The two mixes and the surface are three colours, so each row below can fail
        expect(new Set([rule, divider, canvas]).size).toBe(3);
        expect(await borderBelow(table.locator("th"))).toEqual([rule, rule]);
        const rows = table.locator("tbody tr");
        expect(await borderBelow(rows.nth(0).locator("td"))).toEqual([
          divider,
          divider,
        ]);
        expect(await borderBelow(rows.nth(1).locator("td"))).toEqual([
          rule,
          rule,
        ]);
        expect(contrast(rule, canvas)).toBeGreaterThan(
          contrast(divider, canvas),
        );
        // The tokens, set on the root element, paint the rules
        await page.evaluate(() => {
          const root = document.documentElement.style;
          root.setProperty("--sdt-header-border", "rgb(1, 2, 3)");
          root.setProperty("--sdt-border", "rgb(4, 5, 6)");
        });
        expect(await borderBelow(table.locator("th"))).toEqual([
          "rgb(1, 2, 3)",
          "rgb(1, 2, 3)",
        ]);
        expect(await borderBelow(table.locator("td"))).toEqual([
          "rgb(4, 5, 6)",
          "rgb(4, 5, 6)",
          "rgb(1, 2, 3)",
          "rgb(1, 2, 3)",
        ]);
      });
    }
  for (const host of HOSTS) {
    test(`on the ${host} host: the empty message's cell has the header's rule below it`, async ({
      page,
    }) => {
      await page.goto(`/host-${host}.html?rows=0`);
      const cell = page.getByRole("table", { name: "Orders" }).locator("td");
      await expect(cell).toHaveCount(1);
      expect(await borderBelow(cell)).toEqual([
        await computed(page, HEADER_RULE),
      ]);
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
// The number of lines a list of boxes takes: the distinct tops, each line's boxes centred on one line
const lines = (boxes: Box[]) =>
  new Set(boxes.map((box) => Math.round(centre(box)))).size;

// "Export" and the controls of the line above the table, in document order
async function lineItems(page: Page): Promise<Box[]> {
  const items = [
    page.getByRole("button", { name: "Export" }),
    // The search field's element, which holds its label and field
    page.getByRole("searchbox", { name: "Search" }).locator(".."),
    page.getByRole("button", { name: /^Clear filter Id/ }),
    page.getByRole("button", { name: /^Clear filter Name/ }),
    page.getByRole("button", { name: "Clear column filters" }),
    page.getByRole("button", { name: "Reset table" }),
  ];
  return Promise.all(items.map(boxOf));
}
// The table's root: the element that holds the region
const rootOf = (page: Page) =>
  page.getByRole("region", { name: "Orders table" }).locator("..");

// @spec("THEME-60")
test.describe("THEME-60", () => {
  for (const host of HOSTS) {
    test(`on the ${host} host at 1024 px: the controls and the application's button share one line at its end, the heading and the region a line each`, async ({
      page,
    }) => {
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
      expect(lines(items)).toBeGreaterThan(1);
      for (const item of items) expect(item.right).toBeLessThanOrEqual(end + 1);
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
      expect(await visible(all)).toEqual([
        false,
        false,
        true,
        false,
        false,
        false,
        false,
      ]);
      const current = pager.getByRole("button", { name: "Page 1" });
      expect(
        await current.evaluate((element) => {
          const style = getComputedStyle(element);
          return [style.borderTopColor, style.backgroundColor];
        }),
      ).toEqual([await computed(page, EDGE), await computed(page, FILL)]);
      const second = pager.getByRole("button", { name: "Page 2" });
      await second.hover();
      expect(
        await second.evaluate(
          (element) => getComputedStyle(element).borderTopColor,
        ),
      ).toBe(await computed(page, EDGE));
    });
    test(`on the ${host} host at 320 px: the pager's line wraps and does not overflow`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(`/host-${host}.html?pager`);
      const pager = page.getByRole("navigation", { name: "Pages" });
      await expect(pager).toBeVisible();
      expect(lines(await pagerParts(page))).toBeGreaterThan(1);
      const [scroll, client] = await pager.evaluate((element) => [
        element.scrollWidth,
        element.clientWidth,
      ]);
      expect(scroll).toBeLessThanOrEqual(client + 1);
    });
  }
});
