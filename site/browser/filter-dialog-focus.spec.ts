// The filter dialog's opening, closing and focus statements (spec/table.md section 11), against
// site/filter-dialog.html. A dialog is counted by its role and name, never by whether it is visible: an empty popover
// has no box.
import { expect, test, type Page } from "@playwright/test";
import { shiftTabKey, tabKey } from "./reads.ts";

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

// Opens "Name filter" and waits for its field to take focus, so a key goes where the row says
async function openName(page: Page) {
  await nameButton(page).click();
  await expect(
    page.getByLabel("Filter Name text"),
    "could not check: the field has no focus",
  ).toBeFocused();
}

// @spec("FILT-20", "2784e59c")
test("FILT-20, Tab out of an open filter dialog closes it and leaves focus where Tab put it", async ({
  page,
  browserName,
}) => {
  await page.goto("/filter-dialog.html");
  await openName(page);
  await page.keyboard.press(tabKey(browserName));
  await expect(openDialogs(page)).toHaveCount(0);
  await expect(statusButton(page)).toBeFocused();
});

// @spec("FILT-21", "ed49d053")
test("FILT-21, Shift+Tab from a dialog's first field to its own filter button keeps the dialog open", async ({
  page,
  browserName,
}) => {
  await page.goto("/filter-dialog.html");
  await openName(page);
  await page.keyboard.press(shiftTabKey(browserName));
  await expect(nameButton(page)).toBeFocused();
  await expect(
    page.getByRole("dialog", { name: "Name filter", exact: true }),
  ).toHaveCount(1);
});

// @spec("FILT-35", "c3f53fb5")
test.describe("FILT-35, closing a filter dialog emits nothing for text typed and not yet emitted", () => {
  const START = new Date("2026-01-01T00:00:00Z");
  const rows: {
    closedBy: string;
    close: (page: Page, browserName: string) => Promise<void>;
  }[] = [
    { closedBy: "Escape", close: (page) => page.keyboard.press("Escape") },
    {
      closedBy: "a press on the text of a body cell",
      close: (page) => page.getByRole("cell", { name: "Item 1" }).click(),
    },
    {
      closedBy: "Tab",
      close: (page, browserName) => page.keyboard.press(tabKey(browserName)),
    },
  ];
  for (const row of rows)
    test(row.closedBy, async ({ page, browserName }) => {
      // Page time moves only by runFor, so "100 ms" and "1000 ms" are exact
      await page.clock.install({ time: START });
      await page.clock.pauseAt(new Date(START.getTime() + 1000));
      await page.goto("/filter-dialog.html");
      await openName(page);
      await page.keyboard.type("be");
      await page.clock.runFor(100);
      await row.close(page, browserName);
      await expect(
        openDialogs(page),
        "could not check: the dialog is open",
      ).toHaveCount(0);
      await page.clock.runFor(900);
      expect(
        await page.evaluate(
          () => (window as unknown as DialogWindow).__calls.onfilter,
        ),
      ).toEqual([]);
      await nameButton(page).click();
      await expect(page.getByLabel("Filter Name text")).toHaveValue("");
    });
});
