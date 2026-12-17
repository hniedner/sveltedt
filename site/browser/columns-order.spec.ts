// The column order's statements (spec/table.md section 12, "Column order: the chooser's move buttons and their
// announcement") against site/columns.html: the order the table and the chooser show, the buttons "Move earlier" and
// "Move later" of each chooser entry, focus after a move, the announcement in the status region, and the words. The
// page applies every `oncolumnstate` as an application does, unless `?still` is given, and records each call; `?reset`
// passes an `onreset`, `?words` gives the words in German and `?many` makes 1000 columns.
import { expect, test, type Page } from "@playwright/test";
import { pressDisabled, readOnce } from "./exempt.ts";
import {
  box,
  calls,
  chooser,
  columnsButton,
  eachLine,
  emitted,
  expectEmitted,
  lineButton,
  more,
  openChooser,
  set,
} from "./columns-page.ts";
import { settled as frames, openBy, watchAdditions } from "./reads.ts";

const START = new Date("2026-01-01T00:00:00Z");
const move = (page: Page, name: string) =>
  chooser(page).getByRole("button", { name, exact: true });
// The status region of A11Y-14: outside the filter dialogs, which hold their own
const status = (page: Page) => page.locator('[role="status"]:not([popover] *)');
// The label of the chooser's box at `index`: the entry that holds a move button is the one whose box is there
const boxAt = (page: Page, index: number) =>
  chooser(page).getByRole("checkbox").nth(index);

// The two rows of the page, by column
const cell = {
  Name: ["Item 1", "Item 2"],
  Code: ["C-1", "C-2"],
  Date: ["2026-01-01", "2026-01-02"],
} as const;
type Label = keyof typeof cell;

// The header cells and the cells of each row read `labels` in that order
async function expectShown(page: Page, labels: Label[]) {
  await expect(page.getByRole("columnheader")).toHaveText(
    labels.map((label) => new RegExp(`^${label}`)),
  );
  for (const [index, row] of [0, 1].entries())
    await expect(
      page
        .getByRole("row")
        .nth(index + 1)
        .getByRole("cell"),
    ).toHaveText(labels.map((label) => cell[label][row] ?? ""));
}

// Nothing but `oncolumnstate` was called, once, with `next`; a later frame brings no second call
async function expectEmittedOnce(page: Page, next: object) {
  await expectEmitted(page, [next]);
  const { onsort, onfilters, resets } = await calls(page);
  expect({ onsort, onfilters, resets }).toEqual({
    onsort: [],
    onfilters: [],
    resets: 0,
  });
}

// @spec("COL-09")
test.describe("COL-09, the columns, the cells and the chooser follow columnState.order", () => {
  const rows: { order?: string[]; shown: Label[] }[] = [
    { shown: ["Name", "Code", "Date"] },
    { order: ["date", "name", "code"], shown: ["Date", "Name", "Code"] },
    { order: ["code"], shown: ["Code", "Name", "Date"] },
    { order: ["gone", "date"], shown: ["Date", "Name", "Code"] },
    // A column named twice keeps its first place
    { order: ["date", "name", "date"], shown: ["Date", "Name", "Code"] },
  ];
  for (const row of rows)
    test(`order ${JSON.stringify(row.order ?? "not given")}: ${row.shown.join(", ")}`, async ({
      page,
    }) => {
      await page.goto("/columns.html");
      await set(page, {
        columnState: row.order
          ? { hidden: [], order: row.order }
          : { hidden: [] },
      });
      await expectShown(page, row.shown);
      await columnsButton(page).click();
      const boxes = chooser(page).getByRole("checkbox");
      await expect(boxes).toHaveCount(3);
      for (const [index, label] of row.shown.entries())
        await expect(boxes.nth(index)).toHaveAccessibleName(label);
    });
});

// @spec("COL-08")
test.describe("COL-08, a press on a move button emits oncolumnstate once with the whole next state", () => {
  const rows: {
    from: object | null;
    press: string;
    next: object;
  }[] = [
    {
      from: null,
      press: "Move later Name",
      next: { hidden: [], order: ["code", "name", "date"] },
    },
    {
      from: null,
      press: "Move earlier Date",
      next: { hidden: [], order: ["name", "date", "code"] },
    },
    // To an end in one press: first or last among the columns that are not sticky, the others in their order
    {
      from: null,
      press: "Move to start Date",
      next: { hidden: [], order: ["date", "name", "code"] },
    },
    {
      from: null,
      press: "Move to end Name",
      next: { hidden: [], order: ["code", "date", "name"] },
    },
    {
      from: { hidden: ["code"] },
      press: "Move to end Name",
      next: { hidden: ["code"], order: ["code", "date", "name"] },
    },
    {
      from: { hidden: ["code"] },
      press: "Move to start Date",
      next: { hidden: ["code"], order: ["date", "name", "code"] },
    },
    // A hidden column's entry moves it too
    {
      from: { hidden: ["code"] },
      press: "Move to start Code",
      next: { hidden: ["code"], order: ["code", "name", "date"] },
    },
    // The order lists every given column once, as shown, and no other id
    {
      from: { hidden: [], order: ["gone", "date"] },
      press: "Move later Date",
      next: { hidden: [], order: ["name", "date", "code"] },
    },
    // `hidden` and every other key pass on as given; Name moves past the hidden Code, which stays in `order`
    {
      from: { hidden: ["code"], widths: { name: 120 } },
      press: "Move later Name",
      next: {
        hidden: ["code"],
        widths: { name: 120 },
        order: ["code", "name", "date"],
      },
    },
  ];
  for (const row of rows)
    test(`${JSON.stringify(row.from ?? "order not given")}, press "${row.press}"`, async ({
      page,
    }) => {
      await page.goto("/columns.html");
      if (row.from) await set(page, { columnState: row.from });
      await openBy(columnsButton(page));
      await (await lineButton(page, row.press)).click();
      await expectEmittedOnce(page, row.next);
    });

  test("every chooser entry holds Move earlier, Move later and More actions after its box, in that order, each named by its words and the label", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await columnsButton(page).click();
    // The chooser's boxes and buttons in document order, each by its accessible name
    const names = await chooser(page)
      .locator('input[type="checkbox"], button')
      .evaluateAll((els) =>
        els.map((el) =>
          el instanceof HTMLInputElement
            ? `box ${el.labels?.[0]?.textContent?.trim() ?? ""}`
            : (el.textContent ?? "").replace(/\s+/g, " ").trim(),
        ),
      );
    expect(names).toEqual(
      ["Name", "Code", "Date"].flatMap((label) => [
        `box ${label}`,
        ...["Move earlier", "Move later", "More actions"].map(
          (words) => `${words} ${label}`,
        ),
      ]),
    );
  });

  test("in the line More actions opens, Move to start and Move to end follow, in that order, each named by its words and the label", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openBy(columnsButton(page));
    await eachLine(page, ["Name", "Code", "Date"], async (label) => {
      const id = await more(page, label).getAttribute("aria-controls");
      const names = await page
        .locator(`[id="${id ?? ""}"]`)
        .getByRole("button")
        .evaluateAll((els) =>
          els.map((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim()),
        );
      expect(names).toEqual([`Move to start ${label}`, `Move to end ${label}`]);
    });
  });
});

// @spec("COL-10")
test.describe("COL-10, the first column's Move to start and Move earlier and the last's Move later and Move to end are aria-disabled and do nothing", () => {
  const disabled = [
    "Move to start Name",
    "Move earlier Name",
    "Move later Date",
    "Move to end Date",
  ];
  test("those four have aria-disabled, the other move buttons have none", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openBy(columnsButton(page));
    for (const name of disabled) {
      const button = await lineButton(page, name);
      await expect(button).toHaveAttribute("aria-disabled", "true");
    }
    for (const name of [
      "Move later Name",
      "Move to end Name",
      "Move to start Code",
      "Move earlier Code",
      "Move later Code",
      "Move to end Code",
      "Move to start Date",
      "Move earlier Date",
    ]) {
      const button = await lineButton(page, name);
      await expect(button).not.toHaveAttribute("aria-disabled");
    }
  });

  test("a press on any of them emits nothing and leaves focus on it", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    for (const name of disabled) {
      const button = await lineButton(page, name);
      await expect(
        button,
        "could not check: the button has no aria-disabled before the press",
      ).toHaveAttribute("aria-disabled", "true");
      await button.focus();
      await expect(button, "could not check: no focus").toBeFocused();
      for (const press of ["Enter", "Space"]) {
        await page.keyboard.press(press);
        await expect(button).toBeFocused();
      }
      // Playwright treats aria-disabled as not enabled and would wait for ever, but a user's press lands: force it
      await pressDisabled(button);
      await expect(button).toBeFocused();
    }
    await frames(page);
    // The control: a press on an enabled button does emit, and the list holds that call alone
    await move(page, "Move later Name").click();
    await expectEmittedOnce(page, {
      hidden: [],
      order: ["code", "name", "date"],
    });
  });
});

// @spec("COL-11")
test.describe("COL-11, focus stays on the pressed button of the moved column", () => {
  test("two presses of Enter on Move later Name, the dialog open after each", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    const button = move(page, "Move later Name");
    await button.focus();
    await expect(button, "could not check: no focus").toBeFocused();
    await page.keyboard.press("Enter");
    await expect
      .poll(() => emitted(page))
      .toEqual([{ hidden: [], order: ["code", "name", "date"] }]);
    await expect(chooser(page)).toHaveCount(1);
    await expect(boxAt(page, 1)).toHaveAccessibleName("Name");
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await expect
      .poll(() => emitted(page))
      .toEqual([
        { hidden: [], order: ["code", "name", "date"] },
        { hidden: [], order: ["code", "date", "name"] },
      ]);
    await expect(chooser(page)).toHaveCount(1);
    await expect(boxAt(page, 2)).toHaveAccessibleName("Name");
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute("aria-disabled", "true");
  });

  test("Enter on Move to end Name: focus stays on it, now the last column's and aria-disabled", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    const button = await lineButton(page, "Move to end Name");
    await button.focus();
    await expect(button, "could not check: no focus").toBeFocused();
    await page.keyboard.press("Enter");
    await expect
      .poll(() => emitted(page))
      .toEqual([{ hidden: [], order: ["code", "date", "name"] }]);
    await expect(chooser(page)).toHaveCount(1);
    // Name's entry is now the last, with its line still open (COL-41)
    await expect(boxAt(page, 2)).toHaveAccessibleName("Name");
    await expect(more(page, "Name")).toHaveAttribute("aria-expanded", "true");
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute("aria-disabled", "true");
  });

  test("Enter on Move to start Date: focus stays on it, now the first column's and aria-disabled", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    const button = await lineButton(page, "Move to start Date");
    await button.focus();
    await expect(button, "could not check: no focus").toBeFocused();
    await page.keyboard.press("Enter");
    await expect
      .poll(() => emitted(page))
      .toEqual([{ hidden: [], order: ["date", "name", "code"] }]);
    await expect(chooser(page)).toHaveCount(1);
    // Date's entry is now the first, with its line still open (COL-41)
    await expect(boxAt(page, 0)).toHaveAccessibleName("Date");
    await expect(more(page, "Date")).toHaveAttribute("aria-expanded", "true");
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute("aria-disabled", "true");
  });

  // The other direction, and a mouse press: WebKit does not focus a pressed button, so the table must
  test("Enter on Move earlier Date, then a mouse press on Move earlier Code: focus on each pressed button", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    const date = move(page, "Move earlier Date");
    await date.focus();
    await expect(date, "could not check: no focus").toBeFocused();
    await page.keyboard.press("Enter");
    await expect
      .poll(() => emitted(page))
      .toEqual([{ hidden: [], order: ["name", "date", "code"] }]);
    await expect(boxAt(page, 1)).toHaveAccessibleName("Date");
    await expect(date).toBeFocused();
    await move(page, "Move earlier Code").click();
    await expectEmitted(page, [
      { hidden: [], order: ["name", "date", "code"] },
      { hidden: [], order: ["name", "code", "date"] },
    ]);
    await expect(chooser(page)).toHaveCount(1);
    await expect(boxAt(page, 1)).toHaveAccessibleName("Code");
    await expect(move(page, "Move earlier Code")).toBeFocused();
  });

  // A move the application does not follow leaves no claim on focus: a later press on a box, which the application
  // does follow, keeps focus on the box
  test("a move the application does not follow, then a press on a checkbox: focus stays on the checkbox", async ({
    page,
  }) => {
    await page.goto("/columns.html?still");
    await openChooser(page);
    const button = move(page, "Move later Name");
    await button.focus();
    await page.keyboard.press("Enter");
    await expect
      .poll(
        () => emitted(page),
        "could not check: the move was not emitted once",
      )
      .toHaveLength(1);
    const code = box(page, "Code");
    await code.focus();
    await expect(code, "could not check: no focus on the box").toBeFocused();
    await page.keyboard.press("Space");
    await expect
      .poll(
        () => emitted(page),
        "could not check: the press on the box was not emitted",
      )
      .toHaveLength(2);
    await set(page, { columnState: { hidden: ["code"] } });
    await expect(
      code,
      "could not check: the application's state did not reach the chooser",
    ).not.toBeChecked();
    await frames(page);
    await expect(code).toBeFocused();
  });
});

// @spec("COL-12")
test.describe("COL-12, a move is announced once in the status region, when columnState shows it", () => {
  const headers = (page: Page, labels: Label[]) =>
    expect(
      page.getByRole("columnheader"),
      `could not check: the headers do not read ${labels.join(", ")}`,
    ).toHaveText(labels.map((label) => new RegExp(`^${label}`)));

  test("press Move later Name, columnState follows: the words, added once", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    const region = status(page);
    await expect(region, "could not check: no one status region").toHaveCount(
      1,
    );
    const seen = await watchAdditions(region, "Name moved to position 2 of 3");
    await openChooser(page);
    await move(page, "Move later Name").click();
    await expect(region).toContainText("Name moved to position 2 of 3");
    await frames(page);
    await expect(readOnce(() => seen.added())).resolves.toBe(1);
  });

  // Heard, not shown: the element of the words takes no room on screen
  test("the move words' element is no wider and no higher than 1 px", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    await move(page, "Move later Name").click();
    const words = status(page).getByText("Name moved to position 2 of 3", {
      exact: true,
    });
    await expect(
      words,
      "could not check: the move was not announced",
    ).toHaveCount(1);
    const box = await words.boundingBox();
    expect(box, "could not check: the words have no box").not.toBeNull();
    expect(box?.width).toBeLessThanOrEqual(1);
    expect(box?.height).toBeLessThanOrEqual(1);
  });

  test("press Move later Name, columnState stays: no move words, added 0", async ({
    page,
  }) => {
    await page.goto("/columns.html?still");
    const region = status(page);
    await expect(region, "could not check: no one status region").toHaveCount(
      1,
    );
    const seen = await watchAdditions(region, "moved to position");
    await openChooser(page);
    await move(page, "Move later Name").click();
    await expect
      .poll(
        () => emitted(page),
        "could not check: oncolumnstate was not called once",
      )
      .toHaveLength(1);
    // The application answers with the state it had, a new object, as after a save it refused: a state that does not
    // show the move
    await set(page, { columnState: { hidden: [] } });
    await headers(page, ["Name", "Code", "Date"]);
    // Only the first state after the press counts: a later one with the moved order is the application's own change
    await set(page, {
      columnState: { hidden: [], order: ["code", "name", "date"] },
    });
    await headers(page, ["Code", "Name", "Date"]);
    await frames(page);
    await expect(region).not.toContainText("moved to position");
    await expect(readOnce(() => seen.added())).resolves.toBe(0);
  });

  // The position and the count are among all given columns, the hidden Code included, as the chooser lists them
  test("press Move to start Date, columnState follows: Date moved to position 1 of 3", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    const region = status(page);
    const seen = await watchAdditions(region, "Date moved to position 1 of 3");
    await openChooser(page);
    await (await lineButton(page, "Move to start Date")).click();
    await expect(region).toContainText("Date moved to position 1 of 3");
    await frames(page);
    await expect(readOnce(() => seen.added())).resolves.toBe(1);
  });

  test("press Move to end Name, columnState follows: Name moved to position 3 of 3", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    await (await lineButton(page, "Move to end Name")).click();
    await expect(status(page)).toContainText("Name moved to position 3 of 3");
  });

  test("Code hidden, press Move later Name, the state follows: Name moved to position 2 of 3", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await set(page, { columnState: { hidden: ["code"] } });
    await headers(page, ["Name", "Date"]);
    await openChooser(page);
    await move(page, "Move later Name").click();
    await expect(status(page)).toContainText("Name moved to position 2 of 3");
  });

  test("two presses, the state follows each: position 3 of 3 and not position 2 of 3, added once", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    const region = status(page);
    await expect(region, "could not check: no one status region").toHaveCount(
      1,
    );
    const seen = await watchAdditions(region, "Name moved to position 3 of 3");
    await openChooser(page);
    await move(page, "Move later Name").click();
    await expect(
      region,
      "could not check: the first move was not announced",
    ).toContainText("Name moved to position 2 of 3");
    await move(page, "Move later Name").click();
    await expect(region).toContainText("Name moved to position 3 of 3");
    await expect(region).not.toContainText("position 2 of 3");
    await frames(page);
    await expect(readOnce(() => seen.added())).resolves.toBe(1);
  });

  test("no press, the application sets order: no move words, added 0", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    const region = status(page);
    await expect(region, "could not check: no one status region").toHaveCount(
      1,
    );
    const seen = await watchAdditions(region, "moved to position");
    await set(page, {
      columnState: { hidden: [], order: ["code", "name", "date"] },
    });
    await headers(page, ["Code", "Name", "Date"]);
    await frames(page);
    await expect(region).not.toContainText("moved to position");
    await expect(readOnce(() => seen.added())).resolves.toBe(0);
  });

  test("status loading, at 6000 ms a press, the state follows: Still loading and the move words, each in its own element", async ({
    page,
  }) => {
    await page.clock.install({ time: START });
    await page.clock.pauseAt(new Date(START.getTime() + 1000));
    await page.goto("/columns.html");
    await expect(page.getByRole("table", { name: "Items" })).toBeVisible();
    const region = status(page);
    await expect(region, "could not check: no one status region").toHaveCount(
      1,
    );
    await set(page, { status: "loading" });
    await page.clock.runFor(6000);
    await expect(
      region,
      "could not check: Still loading is not shown at 6000 ms",
    ).toContainText("Still loading");
    const seen = await watchAdditions(region, "Name moved to position 2 of 3");
    await openChooser(page);
    await move(page, "Move later Name").click();
    await expect(region).toContainText("Name moved to position 2 of 3");
    await expect(region).toContainText("Still loading");
    // Each in its own element: an element whose whole text is the words
    await expect(
      region.getByText("Name moved to position 2 of 3", { exact: true }),
    ).toHaveCount(1);
    await expect(
      region.getByText("Still loading", { exact: true }),
    ).toHaveCount(1);
    // The paused clock runs no frame: its runFor lets a late second announcement come before the one read
    await page.clock.runFor(100);
    await expect(readOnce(() => seen.added())).resolves.toBe(1);
  });
});

// @spec("COL-30")
test.describe("COL-30, every fixed word of the column order comes from a prop with an English default", () => {
  // The page's German words (site/src/ColumnsPage.svelte) give `columnMore` as "Weitere Aktionen"
  test("moveToStart, moveEarlier, moveLater, moveToEnd and columnMore: the buttons' words, in German", async ({
    page,
  }) => {
    await page.goto("/columns.html?words");
    const dialog = await openBy(
      page.getByRole("button", { name: "Spalten", exact: true }),
    );
    await expect(dialog).toHaveAccessibleName("Spalten");
    const named = (name: string) =>
      dialog.getByRole("button", { name, exact: true });
    for (const label of ["Name", "Code", "Date"]) {
      await expect(named(`Nach vorn ${label}`)).toHaveCount(1);
      await expect(named(`Nach hinten ${label}`)).toHaveCount(1);
      await expect(
        named(`Weitere Aktionen ${label}`),
        "could not check: no More actions in German",
      ).toHaveCount(1);
    }
    // Each line opened by its German "More actions" (the helper's words are English)
    for (const label of ["Name", "Code", "Date"]) {
      await named(`Weitere Aktionen ${label}`).click();
      for (const words of ["Ganz nach vorn", "Ganz nach hinten"])
        await expect(named(`${words} ${label}`)).toHaveCount(1);
    }
    await expect(dialog.getByRole("button", { name: /Move|More/ })).toHaveCount(
      0,
    );
  });

  test("columnMoved: the announcement, in German", async ({ page }) => {
    await page.goto("/columns.html?words");
    const dialog = await openBy(
      page.getByRole("button", { name: "Spalten", exact: true }),
    );
    await dialog
      .getByRole("button", { name: "Nach hinten Name", exact: true })
      .click();
    await expect(status(page)).toContainText(
      "Name steht jetzt an Position 2 von 3",
    );
    await expect(status(page)).not.toContainText("moved to position");
  });

  // The count 1000 goes through columnMoved's `count`, written by the default with the English grouping
  const thousand = async (page: Page) => {
    await page.goto("/columns.html?many");
    await openBy(columnsButton(page));
    await expect(
      chooser(page).getByRole("checkbox"),
      "could not check: the page does not hold 1000 columns",
    ).toHaveCount(1000);
    await move(page, "Move later Name").click();
    await expect(status(page)).toContainText(
      "Name moved to position 2 of 1,000",
    );
  };
  test("columnMoved for a count of 1000: Name moved to position 2 of 1,000", async ({
    page,
  }) => {
    await thousand(page);
  });
  test.describe("under the locale de-DE", () => {
    test.use({ locale: "de-DE" });
    test("columnMoved for a count of 1000: still 1,000", async ({ page }) => {
      await page.goto("/columns.html?many");
      await expect(
        page.evaluate(() => (1000).toLocaleString()),
        "could not check: the locale does not group 1000 as 1.000",
      ).resolves.toBe("1.000");
      await thousand(page);
    });
  });
});

// @spec("COL-20")
test("COL-20, no control resets the column order: the move buttons are there, Reset table is the application's", async ({
  page,
}) => {
  await page.goto("/columns.html?reset");
  await columnsButton(page).click();
  await expect(
    chooser(page),
    "could not check: the chooser is not open",
  ).toHaveCount(1);
  for (const label of ["Name", "Code", "Date"]) {
    await expect(move(page, `Move earlier ${label}`)).toHaveCount(1);
    await expect(move(page, `Move later ${label}`)).toHaveCount(1);
  }
  await expect(page.getByRole("button", { name: /reset column/i })).toHaveCount(
    0,
  );
  const reset = page.getByRole("button", { name: "Reset table", exact: true });
  await expect(
    reset,
    "could not check: the page shows no button Reset table",
  ).toHaveCount(1);
  await reset.click();
  await expect.poll(async () => (await calls(page)).resets).toBe(1);
  await expectEmitted(page, []);
  await expect(readOnce(() => calls(page))).resolves.toHaveProperty(
    "resets",
    1,
  );
});
