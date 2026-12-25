// The filter dialog's opening, closing and focus statements, against
// site/filter-dialog.html. A dialog is counted by its role and name, never by whether it is visible: an empty popover
// has no box.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readOnce } from "./exempt.ts";
import {
  aroundCount,
  edgesShown,
  listenAround,
  openBy,
  settled,
  shiftTabKey,
  tabKey,
  type DialogWindow,
} from "./reads.ts";

// What the page's application listener on `document` counted
const escapes = (page: Page) =>
  page.evaluate(() => (window as unknown as DialogWindow).__calls.escapes);
// Every `onfilters` record so far
const onfilters = (page: Page) =>
  page.evaluate(() => (window as unknown as DialogWindow).__calls.onfilters);
// The open filter dialogs: a closed popover is not rendered, so it has no role in the tree
const openDialogs = (page: Page) => page.getByRole("dialog");

const nameButton = (page: Page) =>
  page.getByRole("button", { name: "Filter Name", exact: true });
const statusButton = (page: Page) =>
  page.getByRole("button", { name: "Filter Status", exact: true });

// @spec("FILT-11")
test.describe("FILT-11, a filter button carries no aria-expanded: its popovertarget gives the state, open exactly while its dialog is", () => {
  const rows: {
    title: string;
    steps: (page: Page, browserName: string) => Promise<void>;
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
    // The other two closes: a press outside (FILT-19, the browser's light dismiss) and Tab out (FILT-20, the dialog's
    // focusout handler)
    {
      title: 'press "Filter Name"; press the text of a body cell',
      steps: async (page) => {
        await openName(page);
        await pressOutsideDialog(
          page,
          page.getByRole("cell", { name: "Item 1", exact: true }),
        );
        await expect(openDialogs(page)).toHaveCount(0);
      },
      expanded: "false",
    },
    {
      title: 'press "Filter Name"; Tab',
      steps: async (page, browserName) => {
        await openName(page);
        await page.keyboard.press(tabKey(browserName));
        await expect(openDialogs(page)).toHaveCount(0);
      },
      expanded: "false",
    },
  ];
  for (const row of rows)
    test(row.title, async ({ page, browserName }) => {
      await page.goto("/filter-dialog.html");
      await row.steps(page, browserName);
      await expect(nameButton(page)).not.toHaveAttribute("aria-expanded");
      // The browser gives the expanded state from popovertarget and the dialog; Playwright's snapshot does not
      await expect(
        page.getByRole("dialog", { name: "Name filter", exact: true }),
      ).toHaveCount(row.expanded === "true" ? 1 : 0);
    });
});

// @spec("FILT-12")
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
    {
      press: "Filter Kind",
      focused: (page: Page) => page.getByLabel("Find Kind options"),
    },
  ];
  for (const row of rows)
    test(`press "${row.press}"`, async ({ page }) => {
      await page.goto("/filter-dialog.html");
      await page.getByRole("button", { name: row.press, exact: true }).click();
      await expect(row.focused(page)).toBeFocused();
    });
});

// @spec("FILT-07")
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

// @spec("FILT-36")
test.describe("FILT-36, an Escape that closes a filter dialog does not reach the application's keydown listener", () => {
  const rows: {
    title: string;
    before: (page: Page, browserName: string) => Promise<void>;
    open: boolean;
    counted: number;
    around?: true;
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
        await openBy(statusButton(page));
        await page
          .getByRole("checkbox", { name: "Inactive", exact: true })
          .click();
      },
      open: true,
      counted: 0,
    },
    {
      title:
        'in "Filter Name text", "Name filter" open, the listener on the element around the table',
      before: async (page) => {
        await nameButton(page).click();
        await page.getByLabel("Filter Name text").focus();
      },
      open: true,
      counted: 0,
      around: true,
    },
    {
      title:
        'on "Filter Name", no dialog open, the listener on the element around the table',
      before: (page) => nameButton(page).focus(),
      open: false,
      counted: 1,
      around: true,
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
    await openBy(statusButton(page));
    await page
      .getByRole("dialog", { name: "Status filter", exact: true })
      .click({ position: { x: 1, y: 1 } });
    await expect(
      openDialogs(page),
      "could not check: the dialog is not open",
    ).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(openDialogs(page)).toHaveCount(0);
    await settled(page);
    await expect(readOnce(() => escapes(page))).resolves.toBe(0);
  });
  for (const row of rows)
    test(row.title, async ({ page, browserName }) => {
      await page.goto("/filter-dialog.html");
      if (row.around) await listenAround(page);
      const counted = row.around ? aroundCount : escapes;
      await row.before(page, browserName);
      await expect(
        openDialogs(page),
        "could not check: the dialog is not as the row starts",
      ).toHaveCount(row.open ? 1 : 0);
      await page.keyboard.press("Escape");
      await expect(openDialogs(page)).toHaveCount(0);
      await expect.poll(() => counted(page)).toBe(row.counted);
      await settled(page);
      await expect(readOnce(() => counted(page))).resolves.toBe(row.counted);
    });
});

// Opens "Name filter" and waits for its field to take focus, so a key goes where the row says
async function openName(page: Page) {
  await openBy(nameButton(page));
  await expect(
    page.getByLabel("Filter Name text"),
    "could not check: the field has no focus",
  ).toBeFocused();
}

// A pointer press on a target outside the open dialog, after proof that the dialog does not cover its click point: the
// point (4 px into the target's box from its start, mid-height, where the press goes) is outside the dialog's box, which
// opens under its button, and the element there is the target or inside it
async function pressOutsideDialog(page: Page, target: Locator) {
  const aim = await target.boundingBox();
  const dialog = await openDialogs(page).boundingBox();
  if (aim === null || dialog === null)
    throw new Error("could not check: the target or the dialog has no box");
  const position = { x: 4, y: aim.height / 2 };
  const point = { x: aim.x + position.x, y: aim.y + position.y };
  expect(
    point.x < dialog.x ||
      point.x > dialog.x + dialog.width ||
      point.y < dialog.y ||
      point.y > dialog.y + dialog.height,
    "the click point lies inside the dialog's box",
  ).toBe(true);
  await expect
    .poll(
      () =>
        target.evaluate((element, { x, y }) => {
          const hit = document.elementFromPoint(x, y);
          return hit !== null && element.contains(hit);
        }, point),
      { message: "the dialog or something else covers the click point" },
    )
    .toBe(true);
  await target.click({ position });
}

// @spec("FILT-20")
test.describe("FILT-20, Tab out of an open filter dialog closes it and leaves focus where Tab put it", () => {
  const rows: {
    keys: string;
    steps: (page: Page, browserName: string) => Promise<void>;
    focused: (page: Page) => Locator;
  }[] = [
    {
      keys: 'press "Filter Name", Tab',
      steps: async (page, browserName) => {
        await openName(page);
        await page.keyboard.press(tabKey(browserName));
      },
      focused: statusButton,
    },
    {
      keys: 'press "Filter Status", Shift+Tab, Shift+Tab',
      steps: async (page, browserName) => {
        await statusButton(page).click();
        await expect(
          page.getByRole("checkbox", { name: "Active", exact: true }),
          "could not check: the first checkbox has no focus",
        ).toBeFocused();
        await page.keyboard.press(shiftTabKey(browserName));
        await expect(
          statusButton(page),
          "could not check: Shift+Tab did not reach the button",
        ).toBeFocused();
        await page.keyboard.press(shiftTabKey(browserName));
      },
      focused: nameButton,
    },
  ];
  for (const row of rows)
    test(row.keys, async ({ page, browserName }) => {
      await page.goto("/filter-dialog.html");
      await row.steps(page, browserName);
      await expect(openDialogs(page)).toHaveCount(0);
      await expect(row.focused(page)).toBeFocused();
    });
});

// @spec("FILT-21")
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

// @spec("FILT-63")
test.describe("FILT-63, a press on the filter button of its open dialog closes it and keeps focus on the button", () => {
  const rows: {
    by: string;
    press: (page: Page, browserName: string) => Promise<void>;
  }[] = [
    { by: "pointer", press: (page) => nameButton(page).click() },
    ...["Enter", "Space"].map((key) => ({
      by: key,
      press: async (page: Page, browserName: string) => {
        await page.keyboard.press(shiftTabKey(browserName));
        await expect(
          nameButton(page),
          "could not check: Shift+Tab did not reach the button",
        ).toBeFocused();
        await page.keyboard.press(key);
      },
    })),
  ];
  for (const row of rows)
    test(`second press by ${row.by}`, async ({ page, browserName }) => {
      await page.goto("/filter-dialog.html");
      await openName(page);
      await row.press(page, browserName);
      await expect(openDialogs(page)).toHaveCount(0);
      await expect(nameButton(page)).toBeFocused();
      await expect(nameButton(page)).not.toHaveAttribute("aria-expanded");
    });
});

// @spec("FILT-35")
test.describe("FILT-35, closing a filter dialog emits nothing for text typed and not yet emitted", () => {
  const START = new Date("2026-01-01T00:00:00Z");
  const rows: {
    closedBy: string;
    close: (page: Page, browserName: string) => Promise<void>;
  }[] = [
    { closedBy: "Escape", close: (page) => page.keyboard.press("Escape") },
    {
      closedBy: "a press on the text of a body cell",
      close: (page) =>
        pressOutsideDialog(page, page.getByRole("cell", { name: "Item 1" })),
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
      await expect(readOnce(() => onfilters(page))).resolves.toEqual([]);
      await nameButton(page).click();
      await expect(page.getByLabel("Filter Name text")).toHaveValue("");
    });
});

// @spec("FILT-34")
test.describe("FILT-34, the open filter dialog is shown whole, also where the region clips its content", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test("a region 20 px tall that scrolls, 20 rows; press Filter Name", async ({
    page,
  }) => {
    await page.goto("/filter-dialog.html?rows=20&short");
    await nameButton(page).click();
    const dialog = page.getByRole("dialog", {
      name: "Name filter",
      exact: true,
    });
    const box = await dialog.boundingBox();
    if (box === null) throw new Error("could not check: the dialog has no box");
    const region = page.getByRole("region", { name: "Items table" });
    const clips = await region.evaluate(
      (element, height) =>
        element.clientHeight < height &&
        element.scrollHeight > element.clientHeight,
      box.height,
    );
    expect(
      clips,
      "could not check: the region is not lower than the dialog, or does not scroll",
    ).toBe(true);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1280);
    expect(box.y + box.height).toBeLessThanOrEqual(800);
    const shown = await edgesShown(dialog, box);
    expect(shown).toEqual([true, true, true, true]);
  });
});

// @spec("FILT-06")
test("FILT-06, opening a filter dialog closes any other open filter dialog", async ({
  page,
}) => {
  await page.goto("/filter-dialog.html");
  await openName(page);
  await statusButton(page).click();
  await expect(openDialogs(page)).toHaveCount(1);
  await expect(openDialogs(page)).toHaveAccessibleName("Status filter");
});

// @spec("FILT-19")
test.describe("FILT-19, a press outside an open filter dialog closes it and acts as a press on what it hits", () => {
  const rows: {
    pressOn: string;
    target: (page: Page) => Locator;
    sorts: number;
  }[] = [
    {
      pressOn: "the text of a body cell",
      target: (page) => page.getByRole("cell", { name: "Item 1", exact: true }),
      sorts: 0,
    },
    {
      pressOn: '"Code"',
      target: (page) => page.getByRole("button", { name: "Code", exact: true }),
      sorts: 1,
    },
  ];
  for (const row of rows)
    test(row.pressOn, async ({ page }) => {
      await page.goto("/filter-dialog.html");
      await openName(page);
      await pressOutsideDialog(page, row.target(page));
      await expect(openDialogs(page)).toHaveCount(0);
      // The frames in which a second call would come, then one read
      await settled(page);
      await expect(
        readOnce(() =>
          page.evaluate(() => (window as unknown as DialogWindow).__calls),
        ),
      ).resolves.toMatchObject({
        onfilters: [],
        onsort: Array(row.sorts).fill(expect.anything()),
        escapes: 0,
      });
      await expect(nameButton(page)).not.toBeFocused();
      await expect(page.getByLabel("Filter Name text")).toHaveCount(0);
    });
});

// @spec("FILT-24")
test.describe("FILT-24, after a badge is pressed, focus moves to its column's filter button", () => {
  const beta = { kind: "text", text: "Beta" };
  const active = { kind: "categorical", selected: ["active"] };
  // The second row keeps Name's filter, so the focus goes by the pressed badge's column, not the first filtered one
  const rows = [
    {
      next: {},
      filters: { name: beta },
      badge: "Clear filter Name: contains “Beta”",
      button: nameButton,
      left: 0,
    },
    {
      next: { name: beta },
      filters: { name: beta, status: active },
      badge: "Clear filter Status: Active",
      button: statusButton,
      left: 1,
    },
  ];
  for (const row of rows)
    test(`${row.badge}: focus it, Enter`, async ({ page }) => {
      // The page sets its filters to the record, as an application does
      await page.goto("/filter-dialog.html?answer");
      await page.evaluate(
        (filters) =>
          (window as unknown as DialogWindow).__table.set({ filters }),
        row.filters,
      );
      const badge = page.getByRole("button", { name: row.badge, exact: true });
      await badge.focus();
      await page.keyboard.press("Enter");
      await expect(badge).toHaveCount(0);
      await expect(row.button(page)).toBeFocused();
      await expect(
        page.getByRole("button", { name: /^Clear filter / }),
      ).toHaveCount(row.left);
      await expect.poll(() => onfilters(page)).toEqual([row.next]);
      await settled(page);
      await expect(readOnce(() => onfilters(page))).resolves.toEqual([
        row.next,
      ]);
    });
});

// @spec("FILT-50")
test.describe("FILT-50, after the badge of a hidden column is pressed, focus moves to the region", () => {
  // Name, the page's column with a text filter, stands in for the example's Code; the application then sends new rows
  // (a resize of the table), and the region keeps focus
  test("Name hidden, its badge, Enter", async ({ page, browserName }) => {
    await page.goto("/filter-dialog.html?answer");
    await page.evaluate(() =>
      (window as unknown as DialogWindow).__table.set({
        hidden: ["name"],
        filters: { name: { kind: "text", text: "x1" } },
      }),
    );
    const region = page.getByRole("region", { name: "Items table" });
    await expect(region).not.toHaveAttribute("tabindex");
    const badge = page.getByRole("button", {
      name: "Clear filter Name (hidden column): contains “x1”",
      exact: true,
    });
    await badge.focus();
    await page.keyboard.press("Enter");
    await expect(badge).toHaveCount(0);
    await expect(region).toBeFocused();
    await page.evaluate(() =>
      (window as unknown as DialogWindow).__table.set({ count: 1 }),
    );
    await expect(page.getByRole("row")).toHaveCount(2);
    // Two frames: a ResizeObserver delivers after the frame's animation callbacks; then one read, not a retry
    await settled(page);
    await expect(
      readOnce(() => region.evaluate((element) => element.matches(":focus"))),
    ).resolves.toBe(true);
    await page.keyboard.press(tabKey(browserName));
    await expect(statusButton(page)).toBeFocused();
    await expect(region).not.toHaveAttribute("tabindex");
  });
});

// A selected value no option has is a choice of its own, and stays one, unticked, until its dialog closes (#1825). Where
// the column has no other choice its filter goes with it, and with the filter what held focus
test.describe("a selected value no option has: unticking or clearing it leaves focus in the table", () => {
  const given = [{ value: "active", label: "Active" }];
  const zeta = { status: { kind: "categorical", selected: ["zeta"] } };
  // The page answers each record at once, as an application does
  async function openPage(page: Page, statusOptions: typeof given) {
    await page.goto("/filter-dialog.html?answer");
    await page.evaluate(
      (next) => (window as unknown as DialogWindow).__table.set(next),
      { statusOptions, filters: zeta },
    );
    await expect(
      page.getByRole("alert"),
      "the invalid-input alert stands in the table's place",
    ).toHaveCount(0);
  }
  const dialog = (page: Page) =>
    page.getByRole("dialog", { name: "Status filter", exact: true });
  const box = (page: Page) =>
    dialog(page).getByRole("checkbox", { name: "zeta", exact: true });
  // Unticks, ticks and unticks "zeta" in the open dialog by Space, each answered before the next
  async function flip(page: Page) {
    for (const [n, ticked] of [false, true, false].entries()) {
      await page.keyboard.press("Space");
      await expect
        .poll(() => onfilters(page))
        .toEqual([{}, zeta, {}].slice(0, n + 1));
      await settled(page);
      await expect(box(page)).toBeChecked({ checked: ticked });
      await expect(box(page)).toBeFocused();
    }
  }
  // Focus after what had it may have gone: two frames, then the element of the table that has it
  async function expectFocusInTable(page: Page) {
    await settled(page);
    await expect(
      page.locator(".sdt :focus"),
      "focus fell to the page body",
    ).toHaveCount(1);
  }

  test("beside an option: Space unticks, ticks and unticks it, then Escape returns focus to the button", async ({
    page,
    browserName,
  }) => {
    await openPage(page, given);
    await openBy(statusButton(page));
    await page.keyboard.press(tabKey(browserName));
    await expect(box(page)).toBeFocused();
    await flip(page);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await settled(page);
    await expect(statusButton(page)).toBeFocused();
  });

  for (const [title, close] of [
    ["Escape", (page: Page) => page.keyboard.press("Escape")],
    [
      "a press on its filter button",
      (page: Page) => statusButton(page).click(),
    ],
  ] as const)
    test(`with no option: Space unticks, ticks and unticks it, then ${title} closes the dialog and leaves focus in the table`, async ({
      page,
    }) => {
      await openPage(page, []);
      await openBy(statusButton(page));
      await expect(box(page)).toBeFocused();
      await flip(page);
      await close(page);
      await expect(dialog(page)).toHaveCount(0);
      await expectFocusInTable(page);
    });

  // The options come with each answer, so they can change under the open dialog
  for (const [title, options, focused] of [
    [
      "in another order",
      [
        { value: "zeta", label: "Zeta" },
        { value: "active", label: "Active" },
      ],
      "Zeta",
    ],
    ["without the focused one", [{ value: "active", label: "Active" }], null],
    ["with none", [], null],
  ] as const)
    test(`new options ${title}: focus stays in the open dialog, and Escape returns it to the button`, async ({
      page,
      browserName,
    }) => {
      await openPage(page, [...given, { value: "zeta", label: "Zeta" }]);
      await page.evaluate(
        (next) => (window as unknown as DialogWindow).__table.set(next),
        { filters: {} },
      );
      await openBy(statusButton(page));
      await page.keyboard.press(tabKey(browserName));
      await expect(
        dialog(page).getByRole("checkbox", { name: "Zeta" }),
      ).toBeFocused();
      await page.evaluate(
        (next) => (window as unknown as DialogWindow).__table.set(next),
        { statusOptions: [...options] },
      );
      await settled(page);
      await expect(
        focused === null
          ? dialog(page)
          : dialog(page).getByRole("checkbox", { name: focused }),
      ).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);
      // Without an option the filter goes with the dialog
      if (options.length > 0) await expect(statusButton(page)).toBeFocused();
      else await expectFocusInTable(page);
    });

  test("the application takes the filter away while focus is in its dialog: focus goes to the table", async ({
    page,
  }) => {
    await openPage(page, given);
    await openBy(statusButton(page));
    await expect(
      dialog(page).getByRole("checkbox", { name: "Active" }),
    ).toBeFocused();
    await page.evaluate(
      (next) => (window as unknown as DialogWindow).__table.set(next),
      { statusOptions: null, filters: {} },
    );
    await expect(statusButton(page)).toHaveCount(0);
    await expectFocusInTable(page);
  });

  test("with no option: its badge, Enter", async ({ page }) => {
    await openPage(page, []);
    const badge = page.getByRole("button", {
      name: "Clear filter Status: zeta",
      exact: true,
    });
    await badge.focus();
    await page.keyboard.press("Enter");
    await expect(badge).toHaveCount(0);
    await expectFocusInTable(page);
  });
});
