// The column chooser's find field (spec/table.md, COL-44 to COL-46, #827) against site/columns.html, where `?many=<n>`
// adds the columns "Extra 1" to "Extra n". A row presses "Columns" and waits for the chooser's own focus, which sits on
// the find field while there is one (COL-26), and puts focus nowhere itself.
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  box,
  chooser,
  columnsButton,
  emitted,
  expectEmitted,
  more,
  pressMore,
  set,
  settled,
} from "./columns-page.ts";
import { axeClean } from "./reads.ts";

const EXTRAS = Array.from({ length: 8 }, (_, index) => `Extra ${index + 1}`);
const ALL = ["Name", "Code", "Date", ...EXTRAS];

const findOf = (page: Page) =>
  chooser(page).getByLabel("Find columns", { exact: true });
// The first button of the line "More actions Code" opens (COL-41)
const farCode = (page: Page) =>
  chooser(page).getByRole("button", {
    name: "Move to start Code",
    exact: true,
  });
// The table's announcement region (A11Y-14), not the chooser's own status element
const announcements = (page: Page) =>
  page.locator('[role="status"]:not([popover] *)');

// `findable`: the row types in the field, so its absence is the failure, not a wait for it
async function open(
  page: Page,
  query: string,
  hidden?: string[],
  findable = false,
) {
  await page.goto(`/columns.html${query}`);
  if (hidden) await set(page, { columnState: { hidden } });
  await columnsButton(page).click();
  await expect(chooser(page)).toHaveCount(1);
  await expect(
    chooser(page).locator("input:focus"),
    "could not check: the chooser gave nothing focus",
  ).toHaveCount(1);
  if (findable)
    await expect(
      findOf(page),
      "could not check: the chooser has no field Find columns",
    ).toHaveCount(1);
}

// Waits until the chooser shows exactly the entries `names`, in that order
async function shows(page: Page, names: string[]) {
  const boxes = chooser(page).getByRole("checkbox");
  await expect(boxes).toHaveCount(names.length);
  for (const [index, name] of names.entries())
    await expect(boxes.nth(index)).toHaveAccessibleName(name);
}

// @spec("COL-44")
test.describe("COL-44, the chooser shows a find field exactly while it lists more than 10 entries", () => {
  const rows: {
    title: string;
    query: string;
    hidden?: string[];
    entries: number;
  }[] = [
    { title: "Name, Code and Date", query: "", entries: 3 },
    { title: "many 7: 10 columns", query: "?many=7", entries: 10 },
    { title: "many 8: 11 columns", query: "?many=8", entries: 11 },
    {
      title: "many 8, three hidden: a hidden column's entry counts",
      query: "?many=8",
      hidden: ["code", "date", "extra-1"],
      entries: 11,
    },
  ];
  for (const row of rows)
    test(row.title, async ({ page }) => {
      await open(page, row.query, row.hidden);
      await expect(chooser(page).getByRole("checkbox")).toHaveCount(
        row.entries,
      );
      if (row.entries <= 10) {
        await expect(chooser(page).getByRole("searchbox")).toHaveCount(0);
        await expect(findOf(page)).toHaveCount(0);
        return;
      }
      await expect(findOf(page)).toHaveCount(1);
      const before = await chooser(page).evaluate((dialog) => {
        const field = dialog.querySelector('input[type="search"]');
        const first = dialog.querySelector('input[type="checkbox"]');
        return (
          field !== null &&
          first !== null &&
          (field.compareDocumentPosition(first) &
            Node.DOCUMENT_POSITION_FOLLOWING) !==
            0
        );
      });
      expect(before, "the find field is not before the first checkbox").toBe(
        true,
      );
    });
});

// @spec("COL-45")
test.describe("COL-45, typing in the find field narrows the entries shown and emits nothing", () => {
  const rows: {
    title: string;
    steps: (page: Page, find: Locator) => Promise<void>;
    shown: string[];
    emitted?: object[];
    after?: (page: Page) => Promise<void>;
  }[] = [
    {
      title: 'type "extra 1"',
      steps: (_, find) => find.pressSequentially("extra 1"),
      shown: ["Extra 1"],
    },
    {
      title: 'type "NAME"',
      steps: (_, find) => find.pressSequentially("NAME"),
      shown: ["Name"],
    },
    {
      title: 'type "a"',
      steps: (_, find) => find.pressSequentially("a"),
      shown: ALL.filter((name) => name !== "Code"),
    },
    {
      title: 'press the box "Code", type "a", then clear the field',
      steps: async (page, find) => {
        await box(page, "Code").click();
        await expect.poll(() => emitted(page)).toHaveLength(1);
        await find.pressSequentially("a");
        await shows(
          page,
          ALL.filter((name) => name !== "Code"),
        );
        await find.clear();
      },
      shown: ALL,
      emitted: [{ hidden: ["code"] }],
      after: (page) => expect(box(page, "Code")).not.toBeChecked(),
    },
    {
      title: 'press "More actions Code", type "name", then clear the field',
      steps: async (page, find) => {
        await pressMore(page, "Code");
        await find.pressSequentially("name");
        await shows(page, ["Name"]);
        await expect(farCode(page)).toHaveCount(0);
        await find.clear();
      },
      shown: ALL,
      after: async (page) => {
        await expect(more(page, "Code")).toHaveAttribute(
          "aria-expanded",
          "true",
        );
        await expect(farCode(page)).toHaveCount(1);
      },
    },
    {
      title: 'type "date", press the box "Date" (the state follows)',
      steps: async (page, find) => {
        await find.pressSequentially("date");
        await box(page, "Date").click();
        await expect.poll(() => emitted(page)).toHaveLength(1);
      },
      shown: ["Date"],
      emitted: [{ hidden: ["date"] }],
      after: (page) => expect(box(page, "Date")).not.toBeChecked(),
    },
    {
      title: 'type "extra 1", press Escape, press "Columns"',
      steps: async (page, find) => {
        await find.pressSequentially("extra 1");
        await page.keyboard.press("Escape");
        await expect(
          chooser(page),
          "could not check: Escape did not close the chooser",
        ).toHaveCount(0);
        await columnsButton(page).click();
        await expect(find).toBeFocused();
      },
      shown: ALL,
      after: (page) => expect(findOf(page)).toHaveValue(""),
    },
  ];
  for (const row of rows)
    test(row.title, async ({ page }) => {
      await open(page, "?many=8", undefined, true);
      await row.steps(page, findOf(page));
      await shows(page, row.shown);
      await row.after?.(page);
      await expectEmitted(page, row.emitted ?? []);
    });

  test('type "extra 1", press "Move earlier Extra 1": the move is in the whole order, announced with the real position', async ({
    page,
  }) => {
    await open(page, "?many=8", undefined, true);
    await findOf(page).pressSequentially("extra 1");
    await shows(page, ["Extra 1"]);
    const button = chooser(page).getByRole("button", {
      name: "Move earlier Extra 1",
      exact: true,
    });
    await expect(button).toHaveCount(1);
    await expect(
      button,
      "the first entry shown is the fourth column: it can move earlier",
    ).not.toHaveAttribute("aria-disabled", /.*/);
    await button.click();
    await expect.poll(() => emitted(page)).toHaveLength(1);
    const [next] = (await settled(page)) as { order: string[] }[];
    expect(next.order.slice(0, 5)).toEqual([
      "name",
      "code",
      "extra-1",
      "date",
      "extra-2",
    ]);
    await expect(announcements(page)).toContainText(
      "Extra 1 moved to position 3 of 11",
    );
    await expect(button).toBeFocused();
    await shows(page, ["Extra 1"]);
  });
});

// @spec("COL-46")
test.describe("COL-46, a find field that matches no entry says so in a status message", () => {
  const rows: { steps: string; typed: string[]; holds: string }[] = [
    { steps: "none", typed: [], holds: "" },
    { steps: 'type "a"', typed: ["a"], holds: "" },
    { steps: 'type "xyz"', typed: ["xyz"], holds: "No columns match." },
    {
      steps: 'type "xyz", then clear the field',
      typed: ["xyz", ""],
      holds: "",
    },
  ];
  for (const row of rows)
    test(row.steps, async ({ page }) => {
      await open(page, "?many=8", undefined, true);
      const status = chooser(page).getByRole("status");
      await expect(status).toHaveCount(1);
      await expect(status).toHaveText("");
      // Marks the element, so the row can tell it is the same one after the steps
      await status.evaluate((element) => {
        element.setAttribute("data-row-mark", "");
      });
      for (const text of row.typed)
        if (text === "") await findOf(page).clear();
        else await findOf(page).pressSequentially(text);
      await expect(status).toHaveText(row.holds);
      await expect(status).toHaveAttribute("data-row-mark", "");
      if (row.holds !== "")
        await expect(chooser(page).getByRole("checkbox")).toHaveCount(0);
    });

  test('type "xyz": axe finds no serious or critical violation', async ({
    page,
  }, testInfo) => {
    await open(page, "?many=8", undefined, true);
    await findOf(page).pressSequentially("xyz");
    await expect(chooser(page).getByRole("status")).toHaveText(
      "No columns match.",
    );
    await axeClean(page, testInfo);
  });

  test("Name, Code and Date: no element with role status", async ({ page }) => {
    await open(page, "");
    await expect(chooser(page).getByRole("checkbox")).toHaveCount(3);
    await expect(chooser(page).getByRole("status")).toHaveCount(0);
  });
});
