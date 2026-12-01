// The filter dialog's opening, closing and focus statements (spec/table.md section 11), against
// site/filter-dialog.html. A dialog is counted by its role and name, never by whether it is visible: an empty popover
// has no box.
import { expect, test, type Page } from "@playwright/test";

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
