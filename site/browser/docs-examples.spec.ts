// The styling guide's rule that gives a control of the application the table's focus ring, read from the page as printed
// (the other blocks without a file of their own: site/docs-examples.test.ts)
import {
  devices,
  expect,
  test,
  type Locator,
  type Page,
} from "@playwright/test";
import { readFileSync } from "node:fs";
import { set } from "./columns-page.ts";

const rule =
  /```css\n(\.my-cell-action:focus-visible \{[\s\S]*?\n\})\n```/.exec(
    readFileSync(new URL("../../docs/styling.md", import.meta.url), "utf8"),
  )?.[1] ?? "";

for (const [tokens, colour] of [
  ["light", "rgb(29, 78, 216)"],
  ["dark", "rgb(147, 197, 253)"],
  ["none", "rgb(0, 0, 0)"],
] as const)
  test(`a link with the guide's class gets the table's own focus ring, the ${tokens} set`, async ({
    page,
  }) => {
    // The site's stylesheet with the guide's rule after it
    await page.route("**/*.css", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: `${await response.text()}\n${rule}`,
      });
    });
    await page.goto(`/table.html?tokens=${tokens}`);
    const link = page.getByRole("link", { name: "After the table" });
    await link.evaluate((element) => element.classList.add("my-cell-action"));
    await link.focus();
    // The ring THEME-70 holds the table's own controls to (focus-ring.spec.ts)
    await expect(link).toHaveCSS("outline-style", "solid");
    await expect(link).toHaveCSS("outline-width", "2px");
    await expect(link).toHaveCSS("outline-offset", "1px");
    await expect(link).toHaveCSS("outline-color", colour);
  });

// The guide's two rules for a table that scrolls in a pane, read from the page as printed
const guide = readFileSync(
  new URL("../../docs/styling.md", import.meta.url),
  "utf8",
);
const [capped = "", pane = ""] = [
  ...guide.matchAll(/```css\n([^`]*@media screen[^`]*)\n```/g),
].map(([, css]) => css);
// The site's stylesheets with the guide's rules after them
async function styled(page: Page, css: string) {
  await page.route("**/*.css", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\n${css}` });
  });
}
async function openPane(page: Page, css: string, wrapper: string) {
  expect(css).toContain(`.${wrapper}`);
  await styled(page, css);
  await page.goto("/sticky.html?region&rows=100");
  await page.locator(".sdt").evaluate((root, name) => {
    const div = document.createElement("div");
    div.className = name;
    root.before(div);
    div.append(root);
    if (name === "pane") {
      const outer = document.createElement("div");
      outer.style.setProperty("block-size", "500px");
      div.before(outer);
      const pager = document.createElement("p");
      pager.textContent = "The pager";
      div.append(pager);
      outer.append(div);
    }
  }, wrapper);
}
const heightOf = (locator: Locator) =>
  locator.evaluate((element) => element.getBoundingClientRect().height);

test("the guide's height for a table of its own: at most the window without 12rem, and its rows scroll in the region", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await openPane(page, capped, "orders");
  await expect.poll(() => heightOf(page.locator(".sdt"))).toBe(800 - 12 * 16);
  await expect
    .poll(() =>
      page
        .locator(".sdt-region")
        .evaluate((region) => region.scrollHeight > region.clientHeight),
    )
    .toBe(true);
});

test("the guide's pane: the table and the pager below it fill its height", async ({
  page,
}) => {
  await openPane(page, pane, "pane");
  await expect.poll(() => heightOf(page.locator(".pane"))).toBe(500);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const box = (selector: string) =>
          document.querySelector(selector)?.getBoundingClientRect();
        const [outer, root, pager] = [".pane", ".sdt", ".pane > p"].map(box);
        return (
          outer !== undefined &&
          root !== undefined &&
          pager !== undefined &&
          root.top === outer.top &&
          root.height > 300 &&
          root.bottom <= pager.top &&
          pager.bottom <= outer.bottom + 0.5
        );
      }),
    )
    .toBe(true);
});

for (const [name, css, wrapper] of [
  ["height for a table of its own", capped, "orders"],
  ["pane", pane, "pane"],
] as const)
  for (const [window, width, height] of [
    // 1366 x 600 at a zoom of 200 %
    ["a window too short for it", 683, 300],
    // The buttons above the rows take several lines
    ["a phone", 320, 577],
  ] as const)
    test(`the guide's ${name}, in ${window}: the table covers nothing that follows it, and the page scrolls`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await openPane(page, css, wrapper);
      await page.locator(".sdt").evaluate((root) => {
        // The pane is as tall as the window
        const outer = root.closest(".pane")?.parentElement;
        outer?.style.setProperty("block-size", "100dvh");
        const next = document.createElement("button");
        next.textContent = "What follows";
        root.after(next);
      });
      const next = page.getByRole("button", { name: "What follows" });
      await next.click({ timeout: 5000 });
      await expect
        .poll(() =>
          page
            .locator(".sdt-region")
            .evaluate(
              (region) => region.scrollHeight <= region.clientHeight + 1,
            ),
        )
        .toBe(true);
    });

const long =
  /```css\n([^`]*\.long-values \{[^`]*)\n```/.exec(
    readFileSync(
      new URL("../../docs/guides/cells-and-filters.md", import.meta.url),
      "utf8",
    ),
  )?.[1] ?? "";
for (const [title, css] of [
  ["without the class's rule it moves Code out of sight", ""],
  ["with it, Code stays in sight", long],
] as const)
  test(`the cells guide's class for long texts, a text of 3,000 letters in Name: ${title}`, async ({
    page,
  }) => {
    expect(long).toContain(".long-value {");
    await styled(page, css);
    await page.goto("/sticky.html?longValues");
    await set(page, { firstName: "W".repeat(3000) });
    await expect(page.locator("tbody td, tbody th").first()).toContainText(
      "WWW",
    );
    const code = page.getByRole("columnheader", { name: "Code" });
    if (css === "") await expect(code).not.toBeInViewport();
    else await expect(code).toBeInViewport({ ratio: 0.99 });
  });

test("the cells guide's class for a long text in an element of a snippet: it breaks in its cell", async ({
  page,
}) => {
  await styled(page, long);
  await page.goto("/sticky.html?longValues");
  await set(page, { firstName: "W".repeat(3000) });
  const links = page.getByRole("link", { name: /^Go W/ });
  await expect(links).toHaveCount(1);
  await links.evaluate((link) => link.classList.add("long-value"));
  await expect(page.getByRole("columnheader", { name: "Date" })).toBeInViewport(
    {
      ratio: 0.99,
    },
  );
});

// Chrome on Android zooms a page out to its widest part, and a sticky header then sticks to that wider page
const viewport =
  /<meta\s+name="viewport"\s+content="([^"]+)"/.exec(
    readFileSync(new URL("../../docs/styling.md", import.meta.url), "utf8"),
  )?.[1] ?? "";
for (const [title, content] of [
  ["without the guide's viewport line the page is wider than the screen", ""],
  ["with it, the page is as wide as the screen", viewport],
] as const)
  test(`a wide table with stickyHeader on an emulated phone: ${title}`, async ({
    browser,
    browserName,
  }) => {
    // Only Chromium emulates a phone's zoom
    if (browserName !== "chromium") return;
    expect(viewport).toContain("minimum-scale=1");
    const context = await browser.newContext({ ...devices["Pixel 7"] });
    const page = await context.newPage();
    await page.route("**/sticky.html*", async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      const given = "width=device-width, initial-scale=1";
      expect(html).toContain(given);
      await route.fulfill({
        response,
        body: html.replace(given, content || given),
      });
    });
    await page.goto("/sticky.html?stickyHeader&cols=30");
    await expect(page.getByRole("table").first()).toBeVisible();
    const seen = await page.evaluate(() => [window.innerWidth, screen.width]);
    if (content === "") expect(seen[0]).toBeGreaterThan(seen[1]);
    else expect(seen[0]).toBe(seen[1]);
    await context.close();
  });
