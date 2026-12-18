// The gallery's entry page and the frame's centring (spec/site.md, section 14, GAL-20 to GAL-22), in each engine of
// playwright.config.ts.
import { expect, test, type Page } from "@playwright/test";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { luminance } from "./gallery-look.ts";
import { axeNone } from "./reads.ts";

const ENTRY = "/gallery/index.html";

// Each example: its page, its tile's name and its previews' file stem
const EXAMPLES = [
  ["staff.html", "SvelteDT stylesheet", "staff"],
  ["plain.html", "Plain CSS", "plain"],
  ["tailwind.html", "Tailwind 4", "tailwind"],
  ["shadcn.html", "shadcn-svelte", "shadcn"],
  ["daisyui.html", "daisyUI", "daisyui"],
  ["bootstrap.html", "Bootstrap 5.3", "bootstrap"],
] as const;

const tiles = (page: Page) =>
  page.getByRole("navigation", { name: "Examples" }).getByRole("link");
// The file stem of each tile's shown preview, in the tiles' order ("" when a tile shows none or more than one)
const shownPreviews = (page: Page) =>
  tiles(page).evaluateAll((links) =>
    links.map((link) => {
      const shown = [...link.querySelectorAll("img")].filter(
        (img) => img.getClientRects().length > 0,
      );
      const only = shown.length === 1 ? shown[0] : undefined;
      if (only === undefined || !only.complete || only.naturalWidth === 0)
        return "";
      return (/([a-z]+-(?:light|dark))[^/]*\.png$/.exec(only.currentSrc) ?? [
        "",
        "",
      ])[1];
    }),
  );

const bodyLightness = async (page: Page) => {
  const value = luminance(
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
  );
  return value > 0.5 ? "light" : value < 0.1 ? "dark" : "neither";
};

// @spec("GAL-20")
test("GAL-20: the entry page shows one tile per example, named after its stack, the whole tile its link", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, ENTRY);
  await expect(tiles(page)).toHaveCount(EXAMPLES.length);
  for (const [index, [href, name]] of EXAMPLES.entries()) {
    const link = tiles(page).nth(index);
    await expect(link).toHaveAttribute("href", href);
    // Its stack's name first, then a line on how it is styled
    const text = (await link.innerText()).trim();
    expect(text.startsWith(name), `${name}: named first in "${text}"`).toBe(
      true,
    );
    expect(
      text.slice(name.length).trim().length,
      `${name}: a line on its styling`,
    ).toBeGreaterThan(10);
    const image = link.getByRole("img");
    await expect(image).toHaveCount(1);
    await expect(image).toHaveAttribute("alt", /\S/);
    // A file of the gallery's folder, never a data: URL: the tiles are drawn by the page's script, which GAL-01's
    // static check does not read; the bundle resolves the file against its own URL
    const src = new URL((await image.getAttribute("src")) ?? "", page.url());
    expect(src.origin).toBe(new URL(page.url()).origin);
    expect(src.pathname).toMatch(/^\/gallery\/\S+\.png$/);
    // The image lies inside the link's box, and a press on it opens the example
    const [outer, inner] = await Promise.all([
      link.boundingBox(),
      image.boundingBox(),
    ]);
    if (!outer || !inner) throw new Error(`${name}: link or image not shown`);
    expect(inner.x).toBeGreaterThanOrEqual(outer.x - 0.5);
    expect(inner.y).toBeGreaterThanOrEqual(outer.y - 0.5);
    expect(inner.x + inner.width).toBeLessThanOrEqual(
      outer.x + outer.width + 0.5,
    );
    expect(inner.y + inner.height).toBeLessThanOrEqual(
      outer.y + outer.height + 0.5,
    );
  }
  await expect
    .poll(() => shownPreviews(page))
    .toEqual(EXAMPLES.map(([, , stem]) => `${stem}-light`));
  await tiles(page)
    .nth(EXAMPLES.length - 1)
    .getByRole("img")
    .click();
  await expect(page).toHaveURL(/\/gallery\/bootstrap\.html$/);
});

// @spec("GAL-21")
test.describe("GAL-21: the entry page follows the scheme switch, its previews too", () => {
  test("light browser, then Dark chosen", async ({ page }, testInfo) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, ENTRY);
    await expect
      .poll(() => shownPreviews(page))
      .toEqual(EXAMPLES.map(([, , stem]) => `${stem}-light`));
    await expect.poll(() => bodyLightness(page)).toBe("light");
    await axeNone(page, testInfo, undefined, "main");
    await page
      .getByRole("combobox", { name: "Colour scheme", exact: true })
      .selectOption({ label: "Dark" });
    await expect
      .poll(() => shownPreviews(page))
      .toEqual(EXAMPLES.map(([, , stem]) => `${stem}-dark`));
    await expect.poll(() => bodyLightness(page)).toBe("dark");
    await axeNone(page, testInfo, undefined, "main");
    await expectNoPolicyBreak(page);
  });

  test("dark browser, System (the default)", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, ENTRY);
    await expect
      .poll(() => shownPreviews(page))
      .toEqual(EXAMPLES.map(([, , stem]) => `${stem}-dark`));
    await expect.poll(() => bodyLightness(page)).toBe("dark");
    await expectNoPolicyBreak(page);
  });
});

// @spec("GAL-22")
test.describe("GAL-22: each gallery page's main is centred", () => {
  for (const path of ["index.html", ...EXAMPLES.map(([href]) => href)] as const)
    test(path, async ({ page }) => {
      await page.setViewportSize({ width: 1600, height: 900 });
      await open(page, `/gallery/${path}`);
      const box = await page.locator("main").boundingBox();
      if (box === null) throw new Error("could not check: no main");
      // The layout's width, without a classic scrollbar an engine may reserve
      const width = await page.evaluate(
        () => document.documentElement.clientWidth,
      );
      expect(box.width, "narrower than the page").toBeLessThan(width - 200);
      const right = width - (box.x + box.width);
      expect(Math.abs(box.x - right)).toBeLessThanOrEqual(1);
    });
});

// @spec("GAL-20")
test("GAL-20: what the entry page's introduction says each example shows, each example's page has as a tab", async ({
  page,
}) => {
  await open(page, ENTRY);
  const intro = await page
    .getByText(/^The same server-driven table/)
    .innerText();
  const claim = /Each example shows (.+?)[;.]/.exec(intro)?.[1];
  expect(
    claim,
    "could not check: the introduction says what each shows",
  ).toBeTruthy();
  // The tab each named part is on a page: "its stylesheet", "its component", "the server handler that answers it"
  const tabs = [
    claim?.includes("stylesheet") ? "Stylesheet" : undefined,
    claim?.includes("component") ? "Component" : undefined,
    claim?.includes("server handler") ? "Server handler" : undefined,
  ].filter((tab) => tab !== undefined);
  expect(tabs, "could not check: the claim names a tab").not.toHaveLength(0);
  for (const [href] of EXAMPLES) {
    await open(page, `/gallery/${href}`);
    for (const tab of tabs)
      await expect(
        page.getByRole("tab", { name: tab, exact: true }),
        `${href}: the tab ${tab}`,
      ).toHaveCount(1);
  }
});
