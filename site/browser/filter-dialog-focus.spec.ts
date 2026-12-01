// The filter dialog's opening, closing and focus statements (spec/table.md section 11), against
// site/filter-dialog.html. A dialog is counted by its role and name, never by whether it is visible: an empty popover
// has no box.
import { expect, test, type Page } from "@playwright/test";
import { shiftTabKey } from "./reads.ts";

type DialogWindow = Window & {
  __calls: { onfilter: unknown[]; onsort: unknown[]; escapes: number };
};

// What the page's application listener on `document` counted
const escapes = (page: Page) =>
  page.evaluate(() => (window as unknown as DialogWindow).__calls.escapes);
// The open filter dialogs: a closed popover is not rendered, so it has no role in the tree
const openDialogs = (page: Page) => page.getByRole("dialog");

const nameButton = (page: Page) =>
  page.getByRole("button", { name: "Filter Name", exact: true });
const statusButton = (page: Page) =>
  page.getByRole("button", { name: "Filter Status", exact: true });

// @spec("FILT-11", "51ab9329")
test.describe("FILT-11, a filter button's aria-expanded is true exactly while its dialog is open", () => {
  const rows: {
    title: string;
    steps: (page: Page) => Promise<void>;
    expanded: string;
  }[] = [
    { title: "none", steps: () => Promise.resolve(), expanded: "false" },
    {
      title: 'press "Filter Name"',
      steps: (page) => nameButton(page).click(),
      expanded: "true",
    },
    {
      title: 'press "Filter Name"; Escape',
      steps: async (page) => {
        await nameButton(page).click();
        await page.keyboard.press("Escape");
      },
      expanded: "false",
    },
    {
      title: 'press "Filter Name"; press "Filter Name"',
      steps: async (page) => {
        await nameButton(page).click();
        await nameButton(page).click();
      },
      expanded: "false",
    },
    {
      title: 'press "Filter Name"; press "Filter Status"',
      steps: async (page) => {
        await nameButton(page).click();
        await statusButton(page).click();
      },
      expanded: "false",
    },
  ];
  for (const row of rows)
    test(row.title, async ({ page }) => {
      await page.goto("/filter-dialog.html");
      await row.steps(page);
      await expect(nameButton(page)).toHaveAttribute(
        "aria-expanded",
        row.expanded,
      );
    });
});

// The statement's third row, "Filter Kind" focusing "Find Kind options", waits for the find field (FILT-52), which
// adds the Kind column to this page
// @spec("FILT-12", "718bce7a")
test.describe("FILT-12, opening a filter dialog moves focus to its first field", () => {
  const rows = [
    {
      press: "Filter Name",
      focused: (page: Page) => page.getByLabel("Filter Name text"),
    },
    {
      press: "Filter Status",
      focused: (page: Page) =>
        page.getByRole("checkbox", { name: "Active", exact: true }),
    },
  ];
  for (const row of rows)
    test(`press "${row.press}"`, async ({ page }) => {
      await page.goto("/filter-dialog.html");
      await page.getByRole("button", { name: row.press, exact: true }).click();
      await expect(row.focused(page)).toBeFocused();
    });
});

// @spec("FILT-07", "6554ae1c")
test("FILT-07, Escape in an open filter dialog closes it and returns focus to its filter button", async ({
  page,
}) => {
  await page.goto("/filter-dialog.html");
  await nameButton(page).click();
  await expect(
    page.getByLabel("Filter Name text"),
    "could not check: the field has no focus",
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(openDialogs(page)).toHaveCount(0);
  await expect(nameButton(page)).toBeFocused();
});

// @spec("FILT-36", "e86db6c9")
test.describe("FILT-36, an Escape that closes a filter dialog does not reach the application's keydown listener", () => {
  const rows: {
    title: string;
    before: (page: Page, browserName: string) => Promise<void>;
    open: boolean;
    counted: number;
  }[] = [
    {
      title: 'in "Filter Name text", "Name filter" open',
      before: async (page) => {
        await nameButton(page).click();
        await page.getByLabel("Filter Name text").focus();
      },
      open: true,
      counted: 0,
    },
    {
      title:
        'on "Filter Name" after Shift+Tab from "Filter Name text", "Name filter" open',
      before: async (page, browserName) => {
        await nameButton(page).click();
        await expect(
          page.getByLabel("Filter Name text"),
          "could not check: the field has no focus",
        ).toBeFocused();
        await page.keyboard.press(shiftTabKey(browserName));
        await expect(
          nameButton(page),
          "could not check: Shift+Tab did not reach the button",
        ).toBeFocused();
      },
      open: true,
      counted: 0,
    },
    {
      title:
        'after a mouse press on the checkbox "Inactive" in "Status filter"',
      before: async (page) => {
        await statusButton(page).click();
        await page
          .getByRole("checkbox", { name: "Inactive", exact: true })
          .click();
      },
      open: true,
      counted: 0,
    },
    {
      title: 'on "Code", no dialog open',
      before: (page) =>
        page.getByRole("button", { name: "Code", exact: true }).focus(),
      open: false,
      counted: 1,
    },
    {
      title: 'on "Filter Name", no dialog open',
      before: (page) => nameButton(page).focus(),
      open: false,
      counted: 1,
    },
  ];
  // Beyond the table: a press on the dialog's own edge, which no engine gives to a field, so in every engine focus stays
  // in the dialog only by its tabindex (the checkbox row shows that only where a pressed checkbox takes no focus)
  test('after a mouse press on the edge of "Status filter"', async ({
    page,
  }) => {
    await page.goto("/filter-dialog.html");
    await statusButton(page).click();
    await page
      .getByRole("dialog", { name: "Status filter", exact: true })
      .click({ position: { x: 1, y: 1 } });
    await expect(
      openDialogs(page),
      "could not check: the dialog is not open",
    ).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(openDialogs(page)).toHaveCount(0);
    expect(await escapes(page)).toBe(0);
  });
  for (const row of rows)
    test(row.title, async ({ page, browserName }) => {
      await page.goto("/filter-dialog.html");
      await row.before(page, browserName);
      await expect(
        openDialogs(page),
        "could not check: the dialog is not as the row starts",
      ).toHaveCount(row.open ? 1 : 0);
      await page.keyboard.press("Escape");
      await expect(openDialogs(page)).toHaveCount(0);
      expect(await escapes(page)).toBe(row.counted);
    });
});
