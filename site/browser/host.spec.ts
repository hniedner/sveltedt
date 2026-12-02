// THEME-10 and THEME-11: the table looks the same whatever the application loaded first (spec/table.md section 6).
// Each host is its own page load: the package's stylesheet alone, or Bootstrap 5.3's compiled CSS first.
import { expect, test, type Page } from "@playwright/test";
import { expectTheme10 } from "./theme-table.ts";

// The package's stylesheet is served as the file the package ships, unbundled, beside the application's file
const PACKAGE_SHEET = "/sdt/styles.css";
const APP_SHEET = "/host-app.css";
const HOSTS = [
  { name: "none", page: "none", before: [] as string[] },
  {
    name: "Bootstrap 5.3",
    page: "bootstrap",
    before: ["/vendor/bootstrap.min.css"],
  },
];

const sheetsOf = (page: Page) =>
  page.evaluate(() =>
    [...document.styleSheets].map(
      (sheet) => new URL(sheet.href ?? "").pathname,
    ),
  );

// @spec("THEME-10")
test.describe("THEME-10", () => {
  for (const host of HOSTS)
    for (const rows of [2, 0]) {
      test(`on the ${host.name} host with ${rows} rows: the stylesheets are in order and every named property has its value`, async ({
        page,
      }) => {
        await page.goto(`/host-${host.page}.html?rows=${rows}`);
        await expect(
          page.getByRole("table", { name: "Orders" }),
        ).toBeAttached();
        expect(await sheetsOf(page)).toEqual([...host.before, PACKAGE_SHEET]);
        await expectTheme10(page, rows);
      });
    }
});

// @spec("THEME-11")
test.describe("THEME-11", () => {
  for (const host of ["none", "bootstrap"]) {
    test(`on the ${host} host: an application rule of a class and an element overrides the cell padding`, async ({
      page,
    }) => {
      await page.goto(`/host-${host}-app.html?app`);
      await expect(page.getByRole("table", { name: "Orders" })).toBeAttached();
      expect(await sheetsOf(page)).toEqual([
        ...(host === "none" ? [] : ["/vendor/bootstrap.min.css"]),
        PACKAGE_SHEET,
        APP_SHEET,
      ]);
      const padding = (name: string) =>
        page
          .getByRole("region", { name })
          .getByRole("cell")
          .evaluateAll((cells) =>
            cells.map((cell) => {
              const style = getComputedStyle(cell);
              return ["top", "right", "bottom", "left"].map((side) =>
                style.getPropertyValue(`padding-${side}`),
              );
            }),
          );
      // Four body cells each: two rows of two columns
      expect(await padding("Orders table")).toEqual(
        Array(4).fill(["4px", "4px", "4px", "4px"]),
      );
      expect(await padding("Other table")).toEqual(
        Array(4).fill(["8px", "12px", "8px", "12px"]),
      );
    });
  }
});

// The list page takes the stylesheet through the package's export, as a consumer's application does, beside its own
// Tailwind: its cells have the stylesheet's padding
test("the list page's cells have the stylesheet's padding", async ({
  page,
}) => {
  await page.goto("/");
  const cell = page.getByRole("cell").first();
  await expect(cell).toBeAttached();
  expect(
    await cell.evaluate((element) => getComputedStyle(element).padding),
  ).toBe("8px 12px");
});
