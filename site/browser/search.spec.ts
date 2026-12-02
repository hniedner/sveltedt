// The statements of the global search that need an engine (spec/table.md, the global search: FILT-65, FILT-67 and
// FILT-68), against site/filter-dialog.html with `?search`, which shows the search field. The real clock runs: a test
// waits for a call rather than moving time.
import { expect, test, type Page } from "@playwright/test";
import { axeClean, paste } from "./reads.ts";

type SearchWindow = Window & {
  __calls: { onsearch: string[]; onfilter: unknown[]; submits: number };
  __table: { set(props: object): void };
};

const calls = (page: Page) =>
  page.evaluate(() => {
    const { onsearch, onfilter, submits } = (window as unknown as SearchWindow)
      .__calls;
    return { onsearch, onfilter, submits };
  });

// Sets props of the table, as the application's new state does
const set = (page: Page, props: object) =>
  page.evaluate(
    (next) => (window as unknown as SearchWindow).__table.set(next),
    props,
  );

const searchField = (page: Page) =>
  page.getByRole("searchbox", { name: "Search", exact: true });

// @spec("FILT-65")
test.describe("FILT-65, Enter in the search field or a text filter's field does not submit the form", () => {
  for (const row of [
    { name: "Search", address: "/filter-dialog.html?search&form" },
    {
      name: "Search, with searchOnEnter",
      address: "/filter-dialog.html?search&form&enter",
    },
  ])
    test(row.name, async ({ page }) => {
      await page.goto(row.address);
      await searchField(page).pressSequentially("beta");
      await searchField(page).press("Enter");
      expect(await calls(page)).toEqual({
        onsearch: ["beta"],
        onfilter: [],
        submits: 0,
      });
      // The engine submits this form on Enter in the application's own field
      await page.getByLabel("Note").press("Enter");
      expect(
        (await calls(page)).submits,
        "could not check: Enter in Note did not submit",
      ).toBe(1);
    });

  test("Filter Name text, in Name's open dialog", async ({ page }) => {
    await page.goto("/filter-dialog.html?form");
    await page
      .getByRole("button", { name: "Filter Name", exact: true })
      .click();
    const field = page.getByLabel("Filter Name text");
    await expect(
      field,
      "could not check: Name's dialog holds no field",
    ).toBeFocused();
    await field.pressSequentially("beta");
    await field.press("Enter");
    expect(await calls(page)).toEqual({
      onsearch: [],
      onfilter: [{ id: "name", state: { kind: "text", text: "beta" } }],
      submits: 0,
    });
    await page.getByLabel("Note").press("Enter");
    expect(
      (await calls(page)).submits,
      "could not check: Enter in Note did not submit",
    ).toBe(1);
  });
});

// @spec("FILT-67")
test.describe("FILT-67, focus stays in the search field while the result arrives", () => {
  for (const row of [
    { name: "busy", start: { busy: true }, end: { busy: false } },
    {
      name: "status loading",
      start: { status: "loading" },
      end: { status: "ready" },
    },
  ])
    test(row.name, async ({ page }) => {
      await page.goto("/filter-dialog.html?search");
      const field = searchField(page);
      await field.pressSequentially("Item 1");
      await expect
        .poll(async () => (await calls(page)).onsearch)
        .toEqual(["Item 1"]);
      const table = page.getByRole("table", { name: "Items" });
      await set(page, row.start);
      await expect(
        table,
        "could not check: the table did not start loading",
      ).toHaveAttribute("aria-busy", "true");
      await set(page, { search: "Item 1", ...row.end });
      await expect(
        table,
        "could not check: the result did not arrive",
      ).toHaveAttribute("aria-busy", "false");
      await expect(field).toBeFocused();
      await expect(field).toHaveValue("Item 1");
    });
});

// @spec("FILT-68")
test.describe("FILT-68, axe finds no serious or critical violation with the search field shown", () => {
  test("Search empty", async ({ page }, testInfo) => {
    await page.goto("/filter-dialog.html?search");
    await expect(searchField(page)).toHaveValue("");
    await axeClean(page, testInfo, "label");
  });

  test("searchOnEnter, with its hint", async ({ page }, testInfo) => {
    await page.goto("/filter-dialog.html?search&enter");
    await expect(searchField(page)).toHaveAccessibleDescription(
      "Press Enter to apply.",
    );
    await axeClean(page, testInfo, "label");
  });

  test("a refused text, with both messages", async ({ page }, testInfo) => {
    await page.goto("/filter-dialog.html?search");
    const field = searchField(page);
    await paste(page, field, `a\u0001${"x".repeat(300)}`);
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert")).toHaveCount(2);
    await axeClean(page, testInfo, "label");
  });
});
