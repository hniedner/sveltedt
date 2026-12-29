// `stickyHeader="region"` (#1826), against site/sticky.html (parameters: site/src/StickyPage.svelte): the table's region
// scrolls in both axes and the header sticks to the region's top. The application's height goes on the table's root,
// which a row here sets through the CSSOM (`height`, `max-height`), the root being the public class `sdt`. The viewport
// is 1280 by 800 CSS px. The back-to-top triggers and the server render are in src/lib/region-layout.test.ts
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { open } from "./csp.ts";
import { settled, shiftTabKey, tabKey } from "./reads.ts";

test.use({ viewport: { width: 1280, height: 800 } });

const region = (page: Page) =>
  page.getByRole("region", { name: "Items table" });
const root = (page: Page) => page.locator(".sdt");
const headerCell = (page: Page, name: RegExp | string) =>
  page.getByRole("columnheader", { name });
const link = (page: Page, row: string) =>
  page.getByRole("link", { name: `Go Row ${row}` });

async function start(page: Page, query: string): Promise<void> {
  await open(page, `/sticky.html?region${query}`);
  await expect(region(page)).toBeVisible();
}
// The application's styles of an element, by the CSSOM (the page's policy allows no style attribute)
const style = (target: Locator, styles: Record<string, string>) =>
  target.evaluate((element: HTMLElement, styles) => {
    for (const [name, value] of Object.entries(styles))
      element.style.setProperty(name, value);
  }, styles);

const box = (target: Locator) =>
  target.evaluate((element) => {
    const { top, bottom, left, right, width, height } =
      element.getBoundingClientRect();
    return { top, bottom, left, right, width, height };
  });
const scrollOf = (page: Page) =>
  region(page).evaluate((element) => ({
    top: element.scrollTop,
    left: element.scrollLeft,
  }));
// The region scrolled to a place, waited for; right to left counts `left` down from 0
async function scrollRegion(page: Page, top: number, left = 0): Promise<void> {
  await region(page).evaluate(
    (element, to) => element.scrollTo({ ...to, behavior: "instant" }),
    { top, left },
  );
  await expect.poll(() => scrollOf(page)).toEqual({ top, left });
}
// The header's first cell less the region's top, in whole px
const headerDrop = async (page: Page) =>
  Math.round(
    (await box(page.locator("thead th").first())).top -
      (await box(region(page))).top,
  );
// How far `target` starts past the end side of Code's header cell, on the block and the inline axis: below 0 is hidden
async function clearOf(page: Page, target: Locator, rtl = false) {
  const [at, code] = await Promise.all([
    box(target),
    box(headerCell(page, "Code")),
  ]);
  return {
    block: at.top - code.bottom,
    inline: rtl ? code.left - at.right : at.left - code.right,
  };
}
// A key press, then focused by script, two frames. With `preventScroll` only the table's own scroll can move
async function keyFocus(
  page: Page,
  control: Locator,
  preventScroll: boolean,
): Promise<void> {
  await page.keyboard.press("Shift");
  await control.evaluate(
    (element: HTMLElement, preventScroll) => element.focus({ preventScroll }),
    preventScroll,
  );
  await expect(control).toBeFocused();
  await settled(page);
}

for (const rtl of [false, true])
  test(`the header stays at the region's top, whatever stickyTop says, and the sticky columns at its start, above the rows${rtl ? ", right to left" : ""}`, async ({
    page,
  }) => {
    await start(
      page,
      `&stickyTop=48&cols=30&stickyCols=name,code${rtl ? "&rtl" : ""}`,
    );
    await style(root(page), { "max-height": "400px" });
    await scrollRegion(page, 2000, rtl ? -600 : 600);
    await expect.poll(() => headerDrop(page)).toBe(0);
    await expect
      .poll(async () => {
        const [name, inside] = await Promise.all([
          box(headerCell(page, /^Name/)),
          box(region(page)),
        ]);
        return Math.round(
          rtl ? inside.right - name.right : name.left - inside.left,
        );
      })
      .toBe(0);
    // The corner: Name's header is on top of the body's sticky cells and of the header's scrolled cells
    await expect
      .poll(() =>
        headerCell(page, /^Name/).evaluate((cell) => {
          const at = cell.getBoundingClientRect();
          return cell.contains(
            document.elementFromPoint(
              at.left + at.width / 2,
              at.top + at.height / 2,
            ),
          );
        }),
      )
      .toBe(true);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

test("a max height on the root caps: the region scrolls the rows within it, and fewer rows leave it as tall as its table", async ({
  page,
}) => {
  await start(page, "");
  await style(root(page), { "max-height": "600px" });
  await expect
    .poll(async () => (await box(root(page))).height)
    .toBeLessThanOrEqual(600);
  await expect
    .poll(async () => {
      const [outer, inner] = await Promise.all([
        box(root(page)),
        box(region(page)),
      ]);
      return Math.round(outer.bottom - inner.bottom);
    })
    .toBe(0);
  await expect
    .poll(() =>
      region(page).evaluate((el) => el.scrollHeight - el.clientHeight),
    )
    .toBeGreaterThan(0);

  await start(page, "&rows=10");
  await style(root(page), { "max-height": "700px" });
  await expect
    .poll(
      async () =>
        (await box(region(page))).height -
        (await box(page.getByRole("table"))).height,
    )
    .toBeCloseTo(0, 0);
});

test("a fixed height on the root: the region fills what is left of it, also with 3 rows", async ({
  page,
}) => {
  await start(page, "&rows=3&controls");
  await style(root(page), { height: "600px" });
  await expect
    .poll(async () => {
      const [outer, inner] = await Promise.all([
        box(root(page)),
        box(region(page)),
      ]);
      return Math.round(outer.bottom - inner.bottom);
    })
    .toBe(0);
  await expect
    .poll(async () => (await box(region(page))).height)
    .toBeGreaterThan(300);
});

for (const height of ["height", "max-height"])
  test(`a root with ${height} 200px: the region keeps 16rem and overflows downwards, under what stands above it`, async ({
    page,
  }) => {
    await start(page, "&controls");
    await style(root(page), { [height]: "200px" });
    await expect
      .poll(async () => (await box(region(page))).height)
      .toBeCloseTo(256, 0);
    await expect
      .poll(async () => {
        const [outer, inner, heading, search, button] = await Promise.all(
          [
            root(page),
            region(page),
            page.getByText("All items"),
            page.getByRole("searchbox"),
            page.getByRole("button", { name: "Export" }),
          ].map(box),
        );
        return {
          headingInRoot: heading.top >= outer.top - 1,
          searchAbove: search.bottom <= inner.top,
          buttonAbove: button.bottom <= inner.top,
          downwards: inner.bottom > outer.bottom,
        };
      })
      .toEqual({
        headingInRoot: true,
        searchAbove: true,
        buttonAbove: true,
        downwards: true,
      });
  });

test("in a column pane, a root with flex 1 and min-height 0 leaves the pager beside it its place", async ({
  page,
}) => {
  await start(page, "");
  await root(page).evaluate((table: HTMLElement) => {
    const pane = document.createElement("div");
    const pager = document.createElement("div");
    pager.textContent = "Pager of the pane";
    table.before(pane);
    pane.append(table, pager);
    Object.assign(pane.style, {
      display: "flex",
      flexDirection: "column",
      height: "600px",
    });
    Object.assign(table.style, { flex: "1", minHeight: "0" });
  });
  await expect
    .poll(async () => {
      const [pager, inner] = await Promise.all([
        box(page.getByText("Pager of the pane")),
        box(region(page)),
      ]);
      const pane = await box(page.getByText("Pager of the pane").locator(".."));
      return {
        pagerAtPaneEnd: Math.round(pane.bottom - pager.bottom),
        regionToPager: Math.round(pager.top - inner.bottom),
      };
    })
    .toEqual({ pagerAtPaneEnd: 0, regionToPager: 0 });
});

// What stands above the region, each box from the root's top left corner, the look of "Reset table", and where the
// column chooser's dialog opens from its button
async function aboveRegion(page: Page, query: string) {
  await open(page, `/sticky.html?controls&state&rows=10${query}`);
  await expect(region(page)).toBeVisible();
  const reset = page.getByRole("button", { name: "Reset table" });
  const columns = page.getByRole("button", { name: "Columns" });
  const parts = [
    page.getByText("All items"),
    page.getByRole("searchbox"),
    reset,
    columns,
    page.getByRole("combobox"),
    page.getByRole("button", { name: "Export" }),
    region(page),
  ];
  await settled(page);
  const outer = await box(root(page));
  const places = [];
  for (const part of parts) {
    const at = await box(part);
    places.push(
      [at.left - outer.left, at.top - outer.top, at.width].map(Math.round),
    );
  }
  const background = await reset.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await columns.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const [button, opened] = [await box(columns), await box(dialog)];
  return {
    places,
    background,
    dialog: [opened.right - button.right, opened.top - button.bottom].map(
      Math.round,
    ),
  };
}

test("the line above the region is laid out as in the layouts without a region: controls, their look and the chooser's dialog", async ({
  page,
}) => {
  const region = await aboveRegion(page, "&region");
  const without = await aboveRegion(page, "");
  expect(region).toEqual(without);
});

test("the header sticks while it takes at most half the region's height, and again once the region is tall enough", async ({
  page,
}) => {
  await start(page, "");
  await style(root(page), { "max-height": "200px" });
  await expect
    .poll(async () => (await box(region(page))).height)
    .toBeCloseTo(256, 0);
  const grow = (height: string) =>
    style(page.locator("thead th").first(), { "block-size": height });
  // 110 of 256 px: over the viewport layout's 30 %, under half
  await grow("110px");
  await scrollRegion(page, 1000);
  await expect.poll(() => headerDrop(page)).toBe(0);
  await grow("150px");
  await expect.poll(() => headerDrop(page)).toBeLessThan(-500);
  await style(root(page), { "max-height": "700px" });
  await expect.poll(() => headerDrop(page)).toBe(0);
});

test("sticky columns that take more than 70 % of the region's width scroll with the others", async ({
  page,
}) => {
  await start(page, "&cols=30&stickyCols=name,code&vwName");
  await style(root(page), { width: "400px", "max-height": "400px" });
  await scrollRegion(page, 0, 600);
  await expect
    .poll(async () => {
      const [name, inside] = await Promise.all([
        box(headerCell(page, /^Name/)),
        box(region(page)),
      ]);
      return Math.round(name.left - inside.left);
    })
    .toBe(-600);
});

for (const rtl of [false, true])
  test(`a control focused by keyboard under the stuck header and a sticky column is scrolled clear of both${rtl ? ", right to left" : ""}`, async ({
    page,
  }) => {
    await start(
      page,
      `&cols=30&stickyCols=name,code&select${rtl ? "&rtl" : ""}`,
    );
    await style(root(page), { "max-height": "400px" });
    const target = link(page, "020");
    // Half under the header row and half under Code's column
    await target.evaluate((element) => {
      const at = element.getBoundingClientRect();
      const code = document
        .querySelectorAll("thead th")[2]
        .getBoundingClientRect();
      document.querySelector("[role=region]")!.scrollBy({
        top: at.top - (code.bottom - at.height / 2),
        left:
          getComputedStyle(element).direction === "rtl"
            ? at.right - (code.left + at.width / 2)
            : at.left - (code.right - at.width / 2),
        behavior: "instant",
      });
    });
    await expect
      .poll(async () => (await clearOf(page, target, rtl)).block)
      .toBeLessThan(-1);
    await expect
      .poll(async () => (await clearOf(page, target, rtl)).inline)
      .toBeLessThan(-1);
    await keyFocus(page, target, true);
    await expect
      .poll(async () => (await clearOf(page, target, rtl)).block)
      .toBeGreaterThanOrEqual(-0.5);
    await expect
      .poll(async () => (await clearOf(page, target, rtl)).inline)
      .toBeGreaterThanOrEqual(-0.5);
  });

test("Shift+Tab up through the rows leaves no focused control under the stuck header", async ({
  page,
  browserName,
}) => {
  await start(page, "&select&rows=40");
  await style(root(page), { "max-height": "400px" });
  await keyFocus(page, link(page, "030"), false);
  // The rows have scrolled inside the region, under a header that stuck
  await expect.poll(async () => (await scrollOf(page)).top).toBeGreaterThan(0);
  await expect.poll(() => headerDrop(page)).toBe(0);
  // Each row holds its box, then its link: ten presses go up five rows and more
  for (let press = 0; press < 20; press += 1) {
    await page.keyboard.press(shiftTabKey(browserName));
    await settled(page);
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              document.activeElement!.getBoundingClientRect().top -
              document.querySelector("thead th")!.getBoundingClientRect()
                .bottom,
          ),
        { message: `after press ${press + 1}` },
      )
      .toBeGreaterThanOrEqual(-0.5);
  }
  await expect(link(page, "020")).toBeFocused();
});

test("Tab among the header's controls, and into a sticky cell already in view, does not move the rows", async ({
  page,
  browserName,
}) => {
  await start(page, "&select&cols=30&stickyCols=name,code");
  await style(root(page), { "max-height": "400px" });
  await scrollRegion(page, 1000, 300);
  const all = page.locator("thead input[type=checkbox]");
  await keyFocus(page, all, false);
  await page.keyboard.press(tabKey(browserName));
  await expect(page.getByRole("button", { name: /^Name/ })).toBeFocused();
  await settled(page);
  await expect.poll(() => scrollOf(page)).toEqual({ top: 1000, left: 300 });
  // A row's box in the middle of the region
  const middle = await region(page).evaluate((element) => {
    const { top, height } = element.getBoundingClientRect();
    return [...element.querySelectorAll("tbody tr")].findIndex(
      (row) => row.getBoundingClientRect().top > top + height / 2 - 20,
    );
  });
  await keyFocus(
    page,
    page.locator("tbody input[type=checkbox]").nth(middle),
    false,
  );
  await expect.poll(() => scrollOf(page)).toEqual({ top: 1000, left: 300 });
});

test("a region that scrolls only downwards is a Tab stop", async ({ page }) => {
  await start(page, "");
  await style(root(page), { "max-height": "400px" });
  await expect(region(page)).toHaveAttribute("tabindex", "0");
});

test("after a page turn the region is at its top at once, also under smooth scrolling, its sideways place kept", async ({
  page,
}) => {
  await start(page, "&paged&cols=30");
  await style(root(page), { "max-height": "400px" });
  await scrollRegion(page, 1000, 300);
  // The application's smooth scrolling, and every place the region is seen at from here on
  await region(page).evaluate((element: HTMLElement) => {
    element.style.scrollBehavior = "smooth";
    const seen: number[][] = [];
    Object.assign(window, { __seen: seen });
    element.addEventListener("scroll", () =>
      seen.push([element.scrollTop, element.scrollLeft]),
    );
  });
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(link(page, "101")).toBeAttached();
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __seen: number[][] }).__seen),
    )
    .toEqual([[0, 300]]);
});

test("in print the header does not stick and the region cuts nothing off", async ({
  page,
}) => {
  await start(page, "&cols=30");
  await expect(page.locator("thead")).toHaveCSS("position", "sticky");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("thead")).toHaveCSS("position", "static");
  await expect(region(page)).toHaveCSS("overflow-x", "visible");
  await expect(region(page)).toHaveCSS("overflow-y", "visible");
});

test("a few rows in a root too short for them: the region is as tall as its table, not 16rem, and none of it is cut", async ({
  page,
}) => {
  await start(page, "&rows=3");
  await style(root(page), { "max-height": "50px" });
  await expect
    .poll(
      async () =>
        (await box(region(page))).height -
        (await box(page.getByRole("table"))).height,
    )
    .toBeCloseTo(0, 0);
  await expect
    .poll(async () => (await box(region(page))).height)
    .toBeLessThan(200);
});

test("a row with the guide's scroll margin, brought into view, lies below the stuck header", async ({
  page,
}) => {
  await start(page, "");
  await style(root(page), { "max-height": "400px" });
  await scrollRegion(page, 1000);
  await expect.poll(() => headerDrop(page)).toBe(0);
  const row = page.getByRole("row", { name: /Row 010/ });
  await row.evaluate((element: HTMLElement) => {
    const { height } = document.querySelector("thead")!.getBoundingClientRect();
    element.style.setProperty("scroll-margin-block-start", `${height}px`);
    element.scrollIntoView({ block: "nearest", behavior: "instant" });
  });
  await expect
    .poll(async () =>
      Math.round(
        (await box(row)).top - (await box(page.locator("thead"))).bottom,
      ),
    )
    .toBe(0);
});

// The styling guide's rules, as printed, after the site's own
test("the styling guide's rules: a largest height that leaves paper alone, and a column pane with the pager below", async ({
  page,
}) => {
  const guide = readFileSync(
    new URL("../../docs/styling.md", import.meta.url),
    "utf8",
  ).split("## A table in a pane")[1];
  const rules = [...guide.matchAll(/```css\n([\s\S]*?)```/g)]
    .slice(0, 2)
    .map(([, text]) => text);
  expect(rules.join()).toContain("max-block-size");
  await page.route("**/*.css", async (route) => {
    const response = await route.fetch();
    const body = `${await response.text()}\n${rules.join("\n")}`;
    await route.fulfill({ response, body });
  });
  await start(page, "");
  const main = page.locator("main");
  await main.evaluate((element) => element.classList.add("orders"));
  await expect(root(page)).toHaveCSS("max-height", "608px");
  await expect
    .poll(async () => (await box(root(page))).height)
    .toBeCloseTo(608, 0);
  await page.emulateMedia({ media: "print" });
  await expect(root(page)).toHaveCSS("max-height", "none");
  await page.emulateMedia({ media: null });
  await main.evaluate((element) => element.classList.remove("orders"));

  await root(page).evaluate((table) => {
    const around = document.createElement("div");
    const pane = document.createElement("div");
    const pager = document.createElement("div");
    around.style.height = "600px";
    pane.className = "pane";
    pager.textContent = "Pager of the pane";
    table.before(around);
    around.append(pane);
    pane.append(table, pager);
  });
  await expect
    .poll(async () => {
      const pager = page.getByText("Pager of the pane");
      const [last, pane, inner] = await Promise.all([
        box(pager),
        box(page.locator(".pane")),
        box(region(page)),
      ]);
      return [
        pane.height,
        pane.bottom - last.bottom,
        last.top - inner.bottom,
      ].map(Math.round);
    })
    .toEqual([600, 0, 0]);
  // On paper the pager follows the last row
  await page.emulateMedia({ media: "print" });
  await expect
    .poll(async () =>
      Math.round(
        (await box(page.getByText("Pager of the pane"))).top -
          (await box(page.getByRole("table"))).bottom,
      ),
    )
    .toBeGreaterThanOrEqual(0);
});

// Back to an earlier page that shares rows with this one: Chromium keeps a shared row where it is on the screen, which
// moves the region far from the place of a row that goes
for (const [what, row] of [
  ["a control whose row goes", "103"],
  ["a control that moves with its row", "099"],
] as const)
  test(`the application shows other rows while ${what} has focus: what holds focus then is in view, clear of the header`, async ({
    page,
  }) => {
    const show = (offset: number) =>
      page.evaluate(
        (offset) =>
          (
            window as unknown as { __table: { set(next: object): void } }
          ).__table.set({ offset }),
        offset,
      );
    await start(page, "&paged");
    await style(root(page), { "max-height": "400px" });
    await show(95);
    await expect(link(page, "096")).toBeAttached();
    await scrollRegion(page, 60);
    await keyFocus(page, link(page, row), true);
    await show(0);
    await expect(link(page, "001")).toBeAttached();
    await settled(page);
    await settled(page);
    await expect(page.locator("tbody :focus")).toHaveCount(1);
    await expect
      .poll(async () => {
        const [at, pane, head] = await Promise.all([
          box(page.locator("tbody :focus")),
          box(region(page)),
          box(headerCell(page, "Code")),
        ]);
        return [at.top - head.bottom, pane.bottom - at.bottom].every(
          (room) => room >= -1,
        );
      })
      .toBe(true);
  });

for (const [width, height, above] of [
  [420, 300, 300],
  [1000, 600, 400],
] as const)
  test(`Tab through a region partly below a window of ${width} by ${height} px keeps each focused control inside the window`, async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width, height });
    await start(page, "&rows=30&select");
    await style(root(page), { "max-height": "400px" });
    await style(page.locator("main"), { margin: `${above}px 0 900px` });
    await keyFocus(
      page,
      page.getByRole("button", { name: "Before the table" }),
      false,
    );
    const out: string[] = [];
    for (let press = 0; press < 40; press += 1) {
      await page.keyboard.press(tabKey(browserName));
      await settled(page);
      await settled(page);
      const place = await page.evaluate(() => {
        const element = document.activeElement!;
        // The region is a stop too, and taller than the window
        if (element.matches(".sdt-region")) return null;
        const { top, bottom } = element.getBoundingClientRect();
        return top >= -1 && bottom <= innerHeight + 1
          ? null
          : `${element.closest("tr")?.textContent.trim() ?? element.className} at ${top}`;
      });
      if (place !== null) out.push(place);
    }
    expect(out).toEqual([]);
  });

test("a control on the line above the region, focused out of sight without a scroll, moves neither the window nor the region", async ({
  page,
}) => {
  await start(page, "&rows=30&controls&state");
  await style(root(page), { "max-height": "400px" });
  await style(page.locator("main"), { margin: "0 0 2000px" });
  const control = root(page).locator("button:not(.sdt-region button)").first();
  await scrollRegion(page, 100);
  await page.evaluate(() => scrollTo({ top: 900, behavior: "instant" }));
  await expect(control).not.toBeInViewport();
  await keyFocus(page, control, true);
  await settled(page);
  await expect(page.evaluate(() => scrollY)).resolves.toBe(900);
  await expect(scrollOf(page)).resolves.toEqual({ top: 100, left: 0 });
});

test("a row has focus and the region is scrolled sideways: another query's rows keep it there", async ({
  page,
}) => {
  await start(page, "&cols=8&paged&rows=300");
  await style(root(page), { "max-height": "400px" });
  await page.setViewportSize({ width: 500, height: 800 });
  const next = page.getByRole("button", { name: "Next page" });
  const press = () =>
    next.evaluate((button: HTMLButtonElement) => button.click());
  await link(page, "003").focus();
  await press();
  await expect(page.locator("tr.sdt-row:focus")).toHaveCount(1);
  await scrollRegion(page, 0, 200);
  await press();
  await expect(link(page, "103")).toHaveCount(0);
  await expect(page.locator("tr.sdt-row:focus")).toHaveCount(1);
  await settled(page);
  await settled(page);
  await expect(scrollOf(page)).resolves.toMatchObject({ left: 200 });
});
