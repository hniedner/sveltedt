// The column chooser's statements against site/columns.html: the button "Columns", its
// dialog, and the words of the columns. The dialog is counted by its role and name, never by whether it is visible. The
// page applies every `oncolumnstate` as an application does, unless `?still` is given, and records each call.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { pressDisabled, readOnce } from "./exempt.ts";
import {
  box,
  calls,
  chooser,
  columnsButton,
  emitted,
  expectEmitted,
  openChooser,
  set,
} from "./columns-page.ts";
import {
  aroundCount,
  settled,
  listenAround,
  openBy,
  shiftTabKey,
  tabKey,
} from "./reads.ts";

const sortButton = (page: Page, label: string) =>
  page.getByRole("button", { name: label, exact: true });
const escapes = async (page: Page) => (await calls(page)).escapes;

// Shift+Tab from the box "Name" to "Columns", which leaves the chooser open (FILT-21's rule)
async function backToButton(page: Page, browserName: string) {
  await page.keyboard.press(shiftTabKey(browserName));
  await expect(
    columnsButton(page),
    "could not check: Shift+Tab did not reach the button",
  ).toBeFocused();
  await expect(
    chooser(page),
    "could not check: the chooser closed on Shift+Tab",
  ).toHaveCount(1);
}

// @spec("COL-26")
test("COL-26, a press on Columns opens one dialog named Columns and moves focus to its first checkbox", async ({
  page,
}) => {
  await page.goto("/columns.html");
  await expect(
    chooser(page),
    "could not check: the chooser is open before the press",
  ).toHaveCount(0);
  await expect(
    columnsButton(page),
    "could not check: the page shows no button Columns",
  ).toHaveCount(1);
  await columnsButton(page).click();
  await expect(chooser(page)).toHaveCount(1);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(columnsButton(page)).toHaveAttribute("aria-expanded", "true");
  await expect(box(page, "Name")).toBeFocused();
});

// @spec("COL-26")
test("COL-26, with many 8 the chooser has 11 entries and focus goes to Find columns", async ({
  page,
}) => {
  await page.goto("/columns.html?many=8");
  await columnsButton(page).click();
  await expect(chooser(page)).toHaveCount(1);
  await expect(chooser(page).getByRole("checkbox")).toHaveCount(11);
  await expect(
    chooser(page).getByLabel("Find columns", { exact: true }),
  ).toBeFocused();
});

// A pointer press on a target outside the open chooser, at the middle of the first stretch of the target's middle line,
// scanned from its start or from its end where `from` says "end", where the target itself is hit: the chooser opens
// under its button and may cover part of the first header cell, how much depends on the engine and its fonts. The scan
// reads the border box and Playwright's position is from the padding box, so the border is taken off
async function pressOutside(
  page: Page,
  target: Locator,
  from: "start" | "end" = "start",
) {
  const position = await target.evaluate((element, end) => {
    const box = element.getBoundingClientRect();
    const y = box.height / 2;
    const hits = (x: number) => {
      const hit = document.elementFromPoint(box.x + x, box.y + y);
      return hit !== null && element.contains(hit);
    };
    const xs = Array.from({ length: Math.floor(box.width) }, (_, x) =>
      end ? box.width - 1 - x : x,
    );
    const first = xs.findIndex(hits);
    if (first === -1) return null;
    let last = first;
    while (last + 1 < xs.length && hits(xs[last + 1] ?? 0)) last += 1;
    const x = ((xs[first] ?? 0) + (xs[last] ?? 0)) / 2;
    return { x: x - element.clientLeft, y: y - element.clientTop };
  }, from === "end");
  if (position === null)
    throw new Error("could not check: the chooser covers the whole target");
  await target.click({ position });
}

// @spec("COL-27")
test.describe("COL-27, the column chooser closes as a filter dialog closes", () => {
  const rows: {
    then: string;
    steps: (page: Page, browserName: string) => Promise<void>;
    focused: (page: Page) => Promise<void>;
  }[] = [
    {
      then: "press Escape",
      steps: (page) => page.keyboard.press("Escape"),
      focused: (page) => expect(columnsButton(page)).toBeFocused(),
    },
    {
      then: "press on the text of a body cell",
      steps: (page) =>
        pressOutside(page, page.getByRole("cell", { name: "Item 2" })),
      // Two frames after the chooser closed, so a focus the table moved late would be there: not in the dialog and not
      // on "Columns". Read once: a poll would pass on a focus that passes through the page on its way to "Columns"
      focused: async (page) => {
        await settled(page);
        await expect(
          readOnce(() =>
            page.evaluate(() => {
              const active = document.activeElement;
              return active?.closest('[role="dialog"]')
                ? "in a dialog"
                : active?.textContent?.trim() === "Columns"
                  ? "on Columns"
                  : "elsewhere";
            }),
          ),
        ).resolves.toBe("elsewhere");
      },
    },
    {
      // The last focusable control of the dialog, found as a Tab stop: with every line closed it is "More actions Date"
      // (COL-08, COL-41)
      then: "press Tab from the last control in the dialog",
      steps: async (page, browserName) => {
        const last = chooser(page)
          .locator(
            'input:not([disabled]), button:not([disabled]), select, textarea, a[href], [tabindex]:not([tabindex="-1"])',
          )
          .last();
        await expect(
          last,
          "could not check: the last control of the dialog is not More actions Date",
        ).toHaveAccessibleName("More actions Date");
        await last.focus();
        await expect(
          last,
          "could not check: the last control has no focus",
        ).toBeFocused();
        await page.keyboard.press(tabKey(browserName));
      },
      focused: (page) => expect(sortButton(page, "Name")).toBeFocused(),
    },
    {
      then: 'press "Filter Name"',
      steps: (page) =>
        pressOutside(
          page,
          page.getByRole("button", { name: "Filter Name", exact: true }),
          "end",
        ),
      focused: async (page) => {
        await expect(
          page.getByRole("dialog", { name: "Name filter", exact: true }),
        ).toHaveCount(1);
        await expect(page.getByLabel("Filter Name text")).toBeFocused();
      },
    },
    {
      then: 'press "Columns" again',
      steps: (page) => columnsButton(page).click(),
      focused: (page) => expect(columnsButton(page)).toBeFocused(),
    },
    ...["Enter", "Space"].map((key) => ({
      then: `Shift+Tab from "Name" to "Columns", press ${key}`,
      steps: async (page: Page, browserName: string) => {
        await backToButton(page, browserName);
        await page.keyboard.press(key);
      },
      focused: (page: Page) => expect(columnsButton(page)).toBeFocused(),
    })),
  ];
  for (const row of rows)
    test(row.then, async ({ page, browserName }) => {
      await page.goto("/columns.html");
      await openChooser(page);
      await row.steps(page, browserName);
      await expect(chooser(page)).toHaveCount(0);
      await expect(columnsButton(page)).toHaveAttribute(
        "aria-expanded",
        "false",
      );
      await row.focused(page);
    });

  // The control of the Shift+Tab rows: the chooser stays open until Enter or Space, so the rows close it by that key
  test("Shift+Tab from Name to Columns alone leaves the chooser open", async ({
    page,
    browserName,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    await backToButton(page, browserName);
    await expect(columnsButton(page)).toHaveAttribute("aria-expanded", "true");
  });
});

// @spec("COL-28")
test.describe("COL-28, an Escape that closes the column chooser does not reach the application's keydown listener", () => {
  const rows: {
    title: string;
    before: (page: Page, browserName: string) => Promise<void>;
    open: boolean;
    counted: number;
    around?: true;
  }[] = [
    {
      title: 'on the checkbox "Name", the chooser open',
      before: async (page) => {
        await openChooser(page);
        await box(page, "Name").focus();
      },
      open: true,
      counted: 0,
    },
    {
      title: 'after a mouse press on the checkbox "Date" in the open chooser',
      before: async (page) => {
        await openChooser(page);
        await box(page, "Date").click();
        // The press reached the page: the application applied it
        await expect.poll(() => emitted(page)).toHaveLength(1);
      },
      open: true,
      counted: 0,
    },
    {
      title:
        'on "Columns" after Shift+Tab from the checkbox "Name", the chooser open',
      before: async (page, browserName) => {
        await openChooser(page);
        await backToButton(page, browserName);
      },
      open: true,
      counted: 0,
    },
    {
      title:
        'on the checkbox "Name", the chooser open, the listener on the element around the table',
      before: async (page) => {
        await openChooser(page);
        await box(page, "Name").focus();
      },
      open: true,
      counted: 0,
      around: true,
    },
    {
      title:
        'on "Columns", the chooser closed, the listener on the element around the table',
      before: (page) => columnsButton(page).focus(),
      open: false,
      counted: 1,
      around: true,
    },
    {
      title: 'on "Columns", the chooser closed',
      before: (page) => columnsButton(page).focus(),
      open: false,
      counted: 1,
    },
  ];
  for (const row of rows)
    test(row.title, async ({ page, browserName }) => {
      await page.goto("/columns.html");
      if (row.around) await listenAround(page);
      const counted = row.around ? aroundCount : escapes;
      await row.before(page, browserName);
      await expect(
        chooser(page),
        "could not check: the chooser is not as the row starts",
      ).toHaveCount(row.open ? 1 : 0);
      await page.keyboard.press("Escape");
      await expect(chooser(page)).toHaveCount(0);
      await settled(page);
      await expect(readOnce(() => counted(page))).resolves.toBe(row.counted);
    });
});

// @spec("COL-02")
test("COL-02, the chooser holds one checkbox per column, named by its label, in the columns' order, checked while it is shown", async ({
  page,
}) => {
  await page.goto("/columns.html");
  await set(page, { columnState: { hidden: ["code"] } });
  await expect(
    page.getByRole("columnheader", { name: /Code/ }),
    "could not check: Code is not hidden",
  ).toHaveCount(0);
  await expect(
    columnsButton(page),
    "could not check: the page shows no button Columns",
  ).toHaveCount(1);
  await columnsButton(page).click();
  const boxes = chooser(page).getByRole("checkbox");
  await expect(boxes).toHaveCount(3);
  for (const [index, label, checked] of [
    [0, "Name", true],
    [1, "Code", false],
    [2, "Date", true],
  ] as const) {
    await expect(boxes.nth(index)).toHaveAccessibleName(label);
    await expect(boxes.nth(index)).toBeChecked({ checked });
  }
});

// @spec("COL-05")
test.describe("COL-05, a press on a checkbox of the chooser emits oncolumnstate once with the whole next state", () => {
  // The last row: another key and an id that names no column are passed on as given
  const rows = [
    { from: { hidden: [] }, press: "Code", next: { hidden: ["code"] } },
    { from: { hidden: ["code"] }, press: "Code", next: { hidden: [] } },
    {
      from: { hidden: ["code"] },
      press: "Date",
      next: { hidden: ["code", "date"] },
    },
    {
      from: { hidden: ["gone"], order: ["date", "name", "code"] },
      press: "Code",
      next: { hidden: ["gone", "code"], order: ["date", "name", "code"] },
    },
    // A given list naming every column hides none (COL-25): the press builds on the list the table applies
    {
      from: { hidden: ["name", "code", "date"] },
      press: "Code",
      next: { hidden: ["code"] },
    },
  ];
  for (const row of rows)
    test(`${JSON.stringify(row.from)}, press "${row.press}"`, async ({
      page,
    }) => {
      await page.goto("/columns.html");
      await set(page, { columnState: row.from });
      await openBy(columnsButton(page));
      await box(page, row.press).click();
      await expectEmitted(page, [row.next]);
    });
});

// @spec("COL-06")
test("COL-06, a press on a checkbox changes nothing on screen until columnState changes", async ({
  page,
}) => {
  await page.goto("/columns.html?still");
  await openBy(columnsButton(page));
  await box(page, "Code").click();
  // The press reached the application, which changed nothing
  await expect.poll(() => emitted(page)).toHaveLength(1);
  await expect(box(page, "Code")).toBeChecked();
  await expect(page.getByRole("columnheader", { name: /Code/ })).toHaveCount(1);
  await expectEmitted(page, [{ hidden: ["code"] }]);
});

test("a pressed box of the chooser follows its column, hidden and shown again", async ({
  page,
}) => {
  await page.goto("/columns.html");
  await openBy(columnsButton(page));
  const header = page.getByRole("columnheader", { name: /Code/ });
  for (const shown of [false, true]) {
    await box(page, "Code").click();
    await expect(header).toHaveCount(shown ? 1 : 0);
    await expect(box(page, "Code")).toBeChecked({ checked: shown });
  }
});

// @spec("COL-03")
test("COL-03, the chooser does not let the last shown column be hidden", async ({
  page,
}) => {
  await page.goto("/columns.html");
  await set(page, { columnState: { hidden: ["code", "date"] } });
  await openBy(columnsButton(page));
  const name = box(page, "Name");
  await expect(name).toBeChecked();
  await expect(name).toHaveAttribute("aria-disabled", "true");
  await name.focus();
  await expect(name, "could not check: the box has no focus").toBeFocused();
  // A press by the keyboard keeps focus on the box; one by the pointer follows
  await page.keyboard.press("Space");
  await expect(name).toBeFocused();
  // Playwright treats aria-disabled as not enabled and would wait for ever, but a user's press lands: force it
  await pressDisabled(name);
  await expect(name).toBeChecked();
  // The control: a press on a box of a hidden column does emit, and the list holds that call alone
  await box(page, "Code").click();
  await expectEmitted(page, [{ hidden: ["date"] }]);
});

// @spec("COL-23")
test.describe("COL-23, every fixed word of the columns comes from a prop with an English default", () => {
  const pages = [
    {
      address: "/columns.html",
      many: "/columns.html?many=8",
      find: "Find columns",
      none: "No columns match.",
      columns: "Columns",
      hidden: "hidden column",
      summary: "Sort: Code (hidden column) ascending, then Name descending",
    },
    {
      address: "/columns.html?words",
      many: "/columns.html?many=8&words",
      find: "Spalten finden",
      none: "Keine Spalte passt.",
      columns: "Spalten",
      hidden: "ausgeblendet",
      summary:
        "Sortiert: Code (ausgeblendet) aufsteigend, dann Name absteigend",
    },
  ];
  for (const words of pages) {
    test(`columns, ${words.address}: the button and its dialog`, async ({
      page,
    }) => {
      await page.goto(words.address);
      const button = page.getByRole("button", {
        name: words.columns,
        exact: true,
      });
      await expect(button).toHaveCount(1);
      await button.click();
      await expect(
        page.getByRole("dialog", { name: words.columns, exact: true }),
      ).toHaveCount(1);
    });

    test(`findColumns and noColumns, ${words.many}: the field's name and the words of an empty match`, async ({
      page,
    }) => {
      await page.goto(words.many);
      await page
        .getByRole("button", { name: words.columns, exact: true })
        .click();
      const dialog = page.getByRole("dialog", {
        name: words.columns,
        exact: true,
      });
      const field = dialog.getByLabel(words.find, { exact: true });
      await expect(field).toHaveCount(1);
      await field.fill("xyz");
      await expect(dialog.getByRole("status")).toHaveText(words.none);
    });

    test(`hiddenColumn, ${words.address}: the badge of a hidden column`, async ({
      page,
    }) => {
      await page.goto(words.address);
      await set(page, {
        columnState: { hidden: ["name"] },
        filters: { name: { kind: "text", text: "Beta" } },
      });
      await expect(
        page.getByRole("button", {
          name: `Clear filter Name (${words.hidden}): contains “Beta”`,
          exact: true,
        }),
      ).toHaveCount(1);
    });

    test(`sortSummary, ${words.address}: the order in words, with the hidden column as hiddenColumn writes it`, async ({
      page,
    }) => {
      await page.goto(words.address);
      await set(page, {
        columnState: { hidden: ["code"] },
        sort: [
          { id: "code", direction: "asc" },
          { id: "name", direction: "desc" },
        ],
      });
      await expect(page.getByText(words.summary, { exact: true })).toHaveCount(
        1,
      );
    });
  }
});
