// The statements of the global search that need an engine (spec/table.md, the global search: FILT-65, FILT-67 and
// FILT-68), against site/filter-dialog.html with `?search`, which shows the search field. The real clock runs: a test
// waits for a call rather than moving time; where only Enter may apply, `?delay=60000` keeps the pause from applying.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { readOnce } from "./exempt.ts";
import { axeClean, paste, settled } from "./reads.ts";

type SearchWindow = Window & {
  __calls: { onsearch: string[]; onfilters: unknown[]; submits: number };
  __table: { set(props: object): void };
};

const calls = (page: Page) =>
  page.evaluate(() => {
    const { onsearch, onfilters, submits } = (window as unknown as SearchWindow)
      .__calls;
    return { onsearch, onfilters, submits };
  });

// The press made exactly the calls `next`: the first matching read, then two frames in which a late or second call
// would arrive, then one read again (a poll passes at its first match, so it alone cannot rule out a later call)
async function expectExactly<T>(
  page: Page,
  read: () => Promise<T>,
  next: T,
  message?: string,
): Promise<void> {
  await expect.poll(read, { message }).toEqual(next);
  await settled(page);
  await expect(readOnce(read), message).resolves.toEqual(next);
}

// The application's own field Note submits the form on Enter, once: the row's proof that the form submits at all
async function expectNoteSubmits(
  page: Page,
  submits: () => Promise<number> = async () => (await calls(page)).submits,
): Promise<void> {
  await page.getByLabel("Note").press("Enter");
  await expectExactly(
    page,
    submits,
    1,
    "could not check: Enter in Note did not submit once",
  );
}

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
    { name: "Search", address: "/filter-dialog.html?search&form&delay=60000" },
    {
      name: "Search, with searchOnEnter",
      address: "/filter-dialog.html?search&form&enter",
    },
  ])
    test(row.name, async ({ page }) => {
      await page.goto(row.address);
      await searchField(page).pressSequentially("beta");
      await searchField(page).press("Enter");
      await expectExactly(page, () => calls(page), {
        onsearch: ["beta"],
        onfilters: [],
        submits: 0,
      });
      // The engine submits this form on Enter in the application's own field
      await expectNoteSubmits(page);
    });

  test("Filter Name text, in Name's open dialog", async ({ page }) => {
    await page.goto("/filter-dialog.html?form&delay=60000");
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
    await expectExactly(page, () => calls(page), {
      onsearch: [],
      onfilters: [{ name: { kind: "text", text: "beta" } }],
      submits: 0,
    });
    await expectNoteSubmits(page);
  });

  // Kind has 11 options, so its dialog shows the find field (FILT-52); Status's checkboxes are the other fields there
  for (const row of [
    {
      name: "Find Kind options",
      button: "Filter Kind",
      field: "Find Kind options",
      typed: true,
    },
    {
      name: "the checkbox Active",
      button: "Filter Status",
      field: "Active",
      typed: false,
    },
  ])
    test(`${row.name}, in its open dialog`, async ({ page }) => {
      await page.goto("/filter-dialog.html?form");
      await page.getByRole("button", { name: row.button, exact: true }).click();
      const field = page.getByLabel(row.field, { exact: true });
      await expect(
        field,
        "could not check: the dialog holds no field",
      ).toHaveCount(1);
      // A text field has the text typed in it first (FILT-65); a checkbox has none
      if (row.typed) await field.pressSequentially("beta");
      await field.press("Enter");
      await expectExactly(page, () => calls(page), {
        onsearch: [],
        onfilters: [],
        submits: 0,
      });
      await expectNoteSubmits(page);
    });

  // The column chooser's fields, on the columns page (section 12): their Enter is the chooser's, not the form's. With
  // `many` 8 the chooser has the find field (COL-44)
  for (const row of [
    {
      name: "the checkbox Name",
      address: "/columns.html?form",
      field: "Name",
      typed: false,
    },
    {
      name: "Find columns, with many 8",
      address: "/columns.html?form&many=8",
      field: "Find columns",
      typed: true,
    },
  ])
    test(`${row.name}, in the open column chooser`, async ({ page }) => {
      await page.goto(row.address);
      await page.getByRole("button", { name: "Columns", exact: true }).click();
      const field = page
        .getByRole("dialog", { name: "Columns", exact: true })
        .getByLabel(row.field, { exact: true });
      await expect(
        field,
        `could not check: the chooser holds no field ${row.field}`,
      ).toHaveCount(1);
      await field.focus();
      if (row.typed) await field.pressSequentially("beta");
      await field.press("Enter");
      await expectExactly(
        page,
        () =>
          page.evaluate(() => {
            const { oncolumnstate, onsort, onfilters, submits } = (
              window as unknown as {
                __calls: Record<string, unknown[] | number>;
              }
            ).__calls;
            return { oncolumnstate, onsort, onfilters, submits };
          }),
        { oncolumnstate: [], onsort: [], onfilters: [], submits: 0 },
      );
      await expectNoteSubmits(page, () =>
        page.evaluate(
          () =>
            (window as unknown as { __calls: { submits: number } }).__calls
              .submits,
        ),
      );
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
      await set(page, { search: "Item 1", count: 1, ...row.end });
      await expect(
        table,
        "could not check: the result did not arrive",
      ).toHaveAttribute("aria-busy", "false");
      await expect(
        table.getByRole("row"),
        "could not check: the rows did not change",
      ).toHaveCount(2);
      await expect(field).toBeFocused();
      await expect(field).toHaveValue("Item 1");
    });
});

// axe on the page (axeClean), and its label rule passed on the search field itself, so the run covered the field
async function axeWithField(page: Page, testInfo: TestInfo) {
  await axeClean(page, testInfo);
  const field = await new AxeBuilder({ page })
    .include('.sdt input[type="search"]')
    .withRules(["label"])
    .analyze();
  expect(
    field.passes.flatMap((rule) => rule.nodes),
    "could not check: axe's label rule did not pass on the search field",
  ).toHaveLength(1);
}

// @spec("FILT-68")
test.describe("FILT-68, axe finds no serious or critical violation with the search field shown", () => {
  test("Search empty", async ({ page }, testInfo) => {
    await page.goto("/filter-dialog.html?search");
    await expect(searchField(page)).toHaveValue("");
    await axeWithField(page, testInfo);
  });

  test("searchOnEnter, with its hint", async ({ page }, testInfo) => {
    await page.goto("/filter-dialog.html?search&enter");
    await expect(searchField(page)).toHaveAccessibleDescription(
      "Press Enter to apply.",
    );
    await axeWithField(page, testInfo);
  });

  test("a refused text, with both messages", async ({ page }, testInfo) => {
    await page.goto("/filter-dialog.html?search");
    const field = searchField(page);
    await paste(page, field, `a\u0001${"x".repeat(300)}`);
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAccessibleDescription(
      /hidden character.*Use at most 255 characters\./,
    );
    await axeWithField(page, testInfo);
  });
});
