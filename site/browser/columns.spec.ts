// The column chooser's statements (spec/table.md section 12) against site/columns.html: the button "Columns", its
// dialog, and the words of the columns. The dialog is counted by its role and name, never by whether it is visible. The
// page applies every `oncolumnstate` as an application does, unless `?still` is given, and records each call.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { shiftTabKey, tabKey } from "./reads.ts";

type ColumnsWindow = Window & {
  __calls: {
    oncolumnstate: unknown[];
    onsort: unknown[];
    onfilter: unknown[];
    escapes: number;
  };
  __table: { set(props: object): void };
};

// What the page recorded: each callback's arguments and the Escapes its listener on `document` counted
const calls = (page: Page) =>
  page.evaluate(() => {
    const { oncolumnstate, onsort, onfilter, escapes } = (
      window as unknown as ColumnsWindow
    ).__calls;
    return { oncolumnstate, onsort, onfilter, escapes };
  });
const emitted = async (page: Page) => (await calls(page)).oncolumnstate;
const escapes = async (page: Page) => (await calls(page)).escapes;

// Sets props of the table, as the application's new state does
const set = (page: Page, props: object) =>
  page.evaluate(
    (next) => (window as unknown as ColumnsWindow).__table.set(next),
    props,
  );

const columnsButton = (page: Page) =>
  page.getByRole("button", { name: "Columns", exact: true });
const chooser = (page: Page) =>
  page.getByRole("dialog", { name: "Columns", exact: true });
const box = (page: Page, label: string) =>
  chooser(page).getByRole("checkbox", { name: label, exact: true });
const sortButton = (page: Page, label: string) =>
  page.getByRole("button", { name: label, exact: true });

// Presses "Columns", waits for the dialog and puts focus on the first box itself, so a key goes where the row says and
// the rows do not depend on the focus COL-26 states
async function openChooser(page: Page) {
  await columnsButton(page).click();
  await expect(
    chooser(page),
    "could not check: the chooser is not open",
  ).toHaveCount(1);
  await box(page, "Name").focus();
  await expect(
    box(page, "Name"),
    "could not check: the first box has no focus",
  ).toBeFocused();
}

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

// A pointer press on a target outside the open chooser, after proof that the dialog does not cover its click point: the
// point (4 px into the target's box from its start, or from its end where `from` says "end", mid-height, where the press
// goes) is outside the dialog's box and the element there is the target or inside it. The chooser opens under its
// button and its box reaches over the first header cell's filter button, whose far edge still shows
async function pressOutside(
  page: Page,
  target: Locator,
  from: "start" | "end" = "start",
) {
  const aim = await target.boundingBox();
  const dialog = await chooser(page).boundingBox();
  if (aim === null || dialog === null)
    throw new Error("could not check: the target or the dialog has no box");
  const position = {
    x: from === "start" ? 4 : aim.width - 4,
    y: aim.height / 2,
  };
  const point = { x: aim.x + position.x, y: aim.y + position.y };
  expect(
    point.x < dialog.x ||
      point.x > dialog.x + dialog.width ||
      point.y < dialog.y ||
      point.y > dialog.y + dialog.height,
    "the click point lies inside the dialog's box",
  ).toBe(true);
  expect(
    await target.evaluate((element, { x, y }) => {
      const hit = document.elementFromPoint(x, y);
      return hit !== null && element.contains(hit);
    }, point),
    "the dialog or something else covers the click point",
  ).toBe(true);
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
      focused: (page) => expect(columnsButton(page)).not.toBeFocused(),
    },
    {
      // The last focusable control of the dialog, found as a Tab stop: it is the checkbox "Date" now and the move
      // button "Move later Date" once the order's buttons exist (COL-10)
      then: "press Tab from the last control in the dialog",
      steps: async (page, browserName) => {
        const last = chooser(page)
          .locator(
            'input:not([disabled]), button:not([disabled]), select, textarea, a[href], [tabindex]:not([tabindex="-1"])',
          )
          .last();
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
      title: 'on "Columns", the chooser closed',
      before: (page) => columnsButton(page).focus(),
      open: false,
      counted: 1,
    },
  ];
  for (const row of rows)
    test(row.title, async ({ page, browserName }) => {
      await page.goto("/columns.html");
      await row.before(page, browserName);
      await expect(
        chooser(page),
        "could not check: the chooser is not as the row starts",
      ).toHaveCount(row.open ? 1 : 0);
      await page.keyboard.press("Escape");
      await expect(chooser(page)).toHaveCount(0);
      expect(await escapes(page)).toBe(row.counted);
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
  const rows = [
    { from: [], press: "Code", next: ["code"] },
    { from: ["code"], press: "Code", next: [] },
    { from: ["code"], press: "Date", next: ["code", "date"] },
  ];
  for (const row of rows)
    test(`hidden ${JSON.stringify(row.from)}, press "${row.press}"`, async ({
      page,
    }) => {
      await page.goto("/columns.html");
      await set(page, { columnState: { hidden: row.from } });
      await columnsButton(page).click();
      await box(page, row.press).click();
      await expect.poll(() => emitted(page)).toEqual([{ hidden: row.next }]);
    });
});

// @spec("COL-06")
test("COL-06, a press on a checkbox changes nothing on screen until columnState changes", async ({
  page,
}) => {
  await page.goto("/columns.html?still");
  await columnsButton(page).click();
  await box(page, "Code").click();
  // The press reached the application, which changed nothing
  await expect.poll(() => emitted(page)).toHaveLength(1);
  await expect(box(page, "Code")).toBeChecked();
  await expect(page.getByRole("columnheader", { name: /Code/ })).toHaveCount(1);
  expect(await emitted(page)).toHaveLength(1);
});

// @spec("COL-03")
test("COL-03, the chooser does not let the last shown column be hidden", async ({
  page,
}) => {
  await page.goto("/columns.html");
  await set(page, { columnState: { hidden: ["code", "date"] } });
  await columnsButton(page).click();
  const name = box(page, "Name");
  await expect(name).toBeChecked();
  await expect(name).toHaveAttribute("aria-disabled", "true");
  await name.focus();
  await expect(name, "could not check: the box has no focus").toBeFocused();
  // A press by the keyboard keeps focus on the box; one by the pointer follows
  await page.keyboard.press("Space");
  await expect(name).toBeFocused();
  // Playwright treats aria-disabled as not enabled and would wait for ever, but a user's press lands: force it
  await name.click({ force: true });
  await expect(name).toBeChecked();
  // The control: a press on a box of a hidden column does emit, and the list holds that call alone
  await box(page, "Code").click();
  await expect.poll(() => emitted(page)).toEqual([{ hidden: ["date"] }]);
});

// @spec("COL-23")
test.describe("COL-23, every fixed word of the columns comes from a prop with an English default", () => {
  const pages = [
    {
      address: "/columns.html",
      columns: "Columns",
      hidden: "hidden column",
    },
    {
      address: "/columns.html?words",
      columns: "Spalten",
      hidden: "ausgeblendet",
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
      await expect(
        page.getByText(
          `Sort: Code (${words.hidden}) ascending, then Name descending`,
          { exact: true },
        ),
      ).toHaveCount(1);
    });
  }
});
