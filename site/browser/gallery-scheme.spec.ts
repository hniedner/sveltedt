// The gallery's scheme switch (spec/site.md, section 14, GAL-11) on each example page, in each engine of
// playwright.config.ts. The scheme is read from the table's first body cell, as the browser paints it.
import { expect, test, type Page } from "./fixture.ts";
import { channels } from "./colours.ts";
import { listOf, open } from "./csp.ts";
import { axeClean } from "./reads.ts";

const PAGES = [
  ["the staff page", "/gallery/staff.html"],
  ["the plain CSS page", "/gallery/plain.html"],
  ["the Tailwind 4 page", "/gallery/tailwind.html"],
] as const;

const control = (page: Page) =>
  page.getByRole("combobox", { name: "Colour scheme", exact: true });

async function start(page: Page, path: string): Promise<void> {
  await open(page, path);
  await expect(
    page.getByRole("table", { name: "Staff" }).locator("tbody tr"),
  ).toHaveCount(10);
}

// "light" or "dark" by the first body cell's computed background: relative luminance above 0.5, below 0.1
async function painted(page: Page): Promise<string> {
  const colour = await page
    .locator("tbody td")
    .first()
    .evaluate((cell) => {
      // Drawn on a canvas and read back as sRGB, so oklch() and color() read as rgb() does
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (context === null) throw new Error("could not check: no canvas");
      context.fillStyle = getComputedStyle(cell).backgroundColor;
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(
        0,
        0,
        1,
        1,
      ).data;
      return `rgba(${r}, ${g}, ${b}, ${a / 255})`;
    });
  const [r = 0, g = 0, b = 0, a] = channels(colour);
  expect(a, `could not check: ${colour} is not opaque`).toBe(1);
  const linear = (v: number) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const luminance =
    0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  if (luminance > 0.5) return "light";
  if (luminance < 0.1) return "dark";
  return `neither (${colour})`;
}

const choose = (page: Page, label: "System" | "Light" | "Dark") =>
  control(page).selectOption({ label });

// @spec("GAL-11")
test.describe("GAL-11: the scheme switch sets the scheme each example page is painted in, for the session", () => {
  for (const [name, path] of PAGES)
    test.describe(name, () => {
      test("light browser, Dark chosen: dark", async ({ page }) => {
        await page.emulateMedia({ colorScheme: "light" });
        await start(page, path);
        expect(await painted(page), "could not check: not light at first").toBe(
          "light",
        );
        await choose(page, "Dark");
        await expect.poll(() => painted(page)).toBe("dark");
      });

      test("dark browser, Light chosen: light", async ({ page }) => {
        await page.emulateMedia({ colorScheme: "dark" });
        await start(page, path);
        await expect
          .poll(() => painted(page), {
            message: "could not check: not dark at first",
          })
          .toBe("dark");
        await choose(page, "Light");
        await expect.poll(() => painted(page)).toBe("light");
      });

      test("dark browser, System (the default): dark", async ({ page }) => {
        await page.emulateMedia({ colorScheme: "dark" });
        await start(page, path);
        await expect(control(page)).toHaveValue("system");
        await expect.poll(() => painted(page)).toBe("dark");
      });

      test("light browser, Dark chosen, the page reloaded: dark, the switch reads Dark", async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: "light" });
        await start(page, path);
        await choose(page, "Dark");
        await page.reload();
        await expect(
          page.getByRole("table", { name: "Staff" }).locator("tbody tr"),
        ).toHaveCount(10);
        await expect(control(page)).toHaveValue("dark");
        expect(await painted(page)).toBe("dark");
      });

      test("light browser, Dark chosen, then System chosen: light", async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: "light" });
        await start(page, path);
        await choose(page, "Dark");
        await expect.poll(() => painted(page)).toBe("dark");
        await choose(page, "System");
        await expect.poll(() => painted(page)).toBe("light");
      });

      test("light browser, System, then the browser's scheme set to dark: dark", async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: "light" });
        await start(page, path);
        await expect.poll(() => painted(page)).toBe("light");
        await page.emulateMedia({ colorScheme: "dark" });
        await expect.poll(() => painted(page)).toBe("dark");
      });

      test("Dark chosen: axe and the policy", async ({ page }, testInfo) => {
        await page.emulateMedia({ colorScheme: "light" });
        await start(page, path);
        await choose(page, "Dark");
        await expect.poll(() => painted(page)).toBe("dark");
        await axeClean(page, testInfo, "color-contrast");
        expect(await listOf(page)).toEqual([]);
      });
    });
});
