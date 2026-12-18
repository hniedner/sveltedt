// The chooser entry's "More actions" (COL-41, spec/table.md section 12) against site/columns.html, and against
// site/sticky.html for the sticky columns: the disclosure button's state, the line it opens ("Move to start", "Move to
// end", then "Narrower" and "Wider" while the columns are resizable), one line open at a time, the line following its
// column across a move, and every line closed in a chooser opened again. The words are the English defaults.
import { expect, test, type Page } from "@playwright/test";
import {
  chooser,
  columnsButton,
  LINE_WORDS,
  lineButton,
  more,
  openChooser,
  pressMore,
  set,
} from "./columns-page.ts";
import { openBy, tabKey } from "./reads.ts";

const LABELS = ["Name", "Code", "Date"] as const;
const boxAt = (page: Page, index: number) =>
  chooser(page).getByRole("checkbox").nth(index);
// The element that `aria-controls` of an entry's "More actions" names, found in the page by its id
const lineOf = async (page: Page, label: string) => {
  await expect(
    more(page, label),
    `could not check: "More actions ${label}" controls nothing`,
  ).toHaveAttribute("aria-controls", /./);
  const id = await more(page, label).getAttribute("aria-controls");
  return page.locator(`[id="${id ?? ""}"]`);
};
// The buttons of the lines "More actions" opens, found by their words
const lineButtons = (page: Page) =>
  chooser(page).getByRole("button", {
    name: new RegExp(`^(${LINE_WORDS.join("|")}) `),
  });
// Every "More actions" is closed, with no `aria-controls`, and no button of any line is there
async function expectAllClosed(page: Page) {
  await expect(
    chooser(page).getByRole("button", { name: /^More actions / }),
    "could not check: the chooser holds no More actions",
  ).toHaveCount(LABELS.length);
  for (const label of LABELS) {
    await expect(more(page, label)).toHaveAttribute("aria-expanded", "false");
    await expect(more(page, label)).not.toHaveAttribute("aria-controls");
  }
  await expect(lineButtons(page)).toHaveCount(0);
}

// @spec("COL-41")
test.describe("COL-41, the entry's More actions opens the line of its rarer buttons", () => {
  test("as served: each More actions is aria-expanded false with no aria-controls, and there is no Move to start Code", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await columnsButton(page).click();
    await expect(
      chooser(page),
      "could not check: the chooser is not open",
    ).toHaveCount(1);
    await expectAllClosed(page);
    await expect(
      chooser(page).getByRole("button", { name: "Move to start Code" }),
    ).toHaveCount(0);
  });

  test("press More actions Code: it is aria-expanded true, its aria-controls names the element holding Move to start Code and Move to end Code, focus on it", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    await pressMore(page, "Code");
    await expect(more(page, "Code")).toHaveAttribute("aria-expanded", "true");
    const line = await lineOf(page, "Code");
    await expect(line.getByRole("button")).toHaveText([
      "Move to start Code",
      "Move to end Code",
    ]);
    await expect(more(page, "Code")).toBeFocused();
  });

  test("widths {}, press More actions Code: the line holds Move to start, Move to end, Narrower and Wider of Code, in that order", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await set(page, { columnState: { hidden: [], widths: {} } });
    await openChooser(page);
    await pressMore(page, "Code");
    await expect(more(page, "Code")).toHaveAttribute("aria-expanded", "true");
    const line = await lineOf(page, "Code");
    await expect(line.getByRole("button")).toHaveText([
      "Move to start Code",
      "Move to end Code",
      "Narrower Code",
      "Wider Code",
    ]);
  });

  test("press More actions Code, then More actions Date: Code's line is gone and its button aria-expanded false, Date's line is open", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    await pressMore(page, "Code");
    await expect(
      chooser(page).getByRole("button", { name: "Move to start Code" }),
      "could not check: Code's line did not open",
    ).toHaveCount(1);
    await pressMore(page, "Date");
    await expect(more(page, "Date")).toHaveAttribute("aria-expanded", "true");
    await expect(
      chooser(page).getByRole("button", { name: "Move to start Date" }),
    ).toHaveCount(1);
    await expect(more(page, "Code")).toHaveAttribute("aria-expanded", "false");
    await expect(more(page, "Code")).not.toHaveAttribute("aria-controls");
    await expect(
      chooser(page).getByRole("button", { name: /^Move to (start|end) Code$/ }),
    ).toHaveCount(0);
    await expect(lineButtons(page)).toHaveCount(2);
  });

  test("press More actions Code twice: no line is open and focus is on More actions Code", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    await pressMore(page, "Code");
    await expect(
      lineButtons(page),
      "could not check: the first press opened no line",
    ).toHaveCount(2);
    await pressMore(page, "Code");
    await expectAllClosed(page);
    await expect(more(page, "Code")).toBeFocused();
  });

  test("press More actions Code, then Move to end Code: Code's entry is last, its line is open, focus on Move to end Code", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    await pressMore(page, "Code");
    const end = await lineButton(page, "Move to end Code");
    await end.click();
    await expect(
      boxAt(page, 2),
      "could not check: Code did not move to the end",
    ).toHaveAccessibleName("Code");
    await expect(more(page, "Code")).toHaveAttribute("aria-expanded", "true");
    const line = await lineOf(page, "Code");
    await expect(line.getByRole("button")).toHaveText([
      "Move to start Code",
      "Move to end Code",
    ]);
    await expect(end).toBeFocused();
  });

  test("press More actions Code, Escape, then Columns: no line is open", async ({
    page,
  }) => {
    await page.goto("/columns.html");
    await openChooser(page);
    await pressMore(page, "Code");
    await expect(
      lineButtons(page),
      "could not check: the press opened no line",
    ).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(
      chooser(page),
      "could not check: Escape did not close the chooser",
    ).toHaveCount(0);
    await columnsButton(page).click();
    await expect(
      chooser(page),
      "could not check: the chooser did not open again",
    ).toHaveCount(1);
    await expectAllClosed(page);
  });

  // WCAG 2.4.3: with `widths` {}, from Code's box the step buttons and "More actions", and with the line open its buttons
  test("widths {}: Tab goes from Code's box through Move earlier, Move later and More actions, and with the line open on to Move to start, Move to end, Narrower and Wider", async ({
    page,
    browserName,
  }) => {
    await page.goto("/columns.html");
    await set(page, { columnState: { hidden: [], widths: {} } });
    await openChooser(page);
    const walk = async (names: string[]) => {
      for (const name of names) {
        await page.keyboard.press(tabKey(browserName));
        await expect(
          chooser(page).getByRole("button", { name, exact: true }),
        ).toBeFocused();
      }
    };
    await chooser(page).getByRole("checkbox", { name: "Code" }).focus();
    await walk(["Move earlier Code", "Move later Code", "More actions Code"]);
    await page.keyboard.press("Enter");
    await expect(
      more(page, "Code"),
      "could not check: Enter did not open Code's line",
    ).toHaveAttribute("aria-expanded", "true");
    await expect(more(page, "Code")).toBeFocused();
    await walk([
      "Move to start Code",
      "Move to end Code",
      "Narrower Code",
      "Wider Code",
    ]);
  });

  test.describe("sticky columns (Name and Code sticky)", () => {
    const start = async (page: Page, query: string) => {
      await page.goto(`/sticky.html${query}`);
      await openBy(columnsButton(page));
    };

    test("not resizable: there is no More actions Name or More actions Code, and there is More actions Date", async ({
      page,
    }) => {
      await start(page, "?stickyCols=name,code&state");
      await expect(
        more(page, "Date"),
        "could not check: Date has no More actions",
      ).toHaveCount(1);
      await expect(more(page, "Name")).toHaveCount(0);
      await expect(more(page, "Code")).toHaveCount(0);
    });

    // The line of a column that becomes sticky while open goes with its "More actions": no empty line stays, and focus
    // is on the dialog, not dropped to the page
    test("not resizable: Date's line open, Date made sticky: no More actions Date, no line, focus on the dialog", async ({
      page,
    }) => {
      await start(page, "?stickyCols=name,code&state");
      await pressMore(page, "Date");
      await expect(
        more(page, "Date"),
        "could not check: Date's line did not open",
      ).toHaveAttribute("aria-expanded", "true");
      await expect(more(page, "Date")).toBeFocused();
      await expect(
        more(page, "Date"),
        "could not check: the line has an id",
      ).toHaveAttribute("aria-controls", /.+/);
      const line = await more(page, "Date").getAttribute("aria-controls");
      await expect(
        page.locator(`[id="${line}"]`),
        "could not check: the id is the open line's",
      ).toHaveCount(1);
      await set(page, { sticky: ["name", "code", "date"] });
      await expect(
        more(page, "Date"),
        "could not check: Date is still movable",
      ).toHaveCount(0);
      await expect(page.locator(`[id="${line}"]`)).toHaveCount(0);
      await expect(chooser(page)).toBeFocused();
    });

    test("resizable: Name's line open, then the columns made not resizable: no More actions Name, no line, focus on the dialog", async ({
      page,
    }) => {
      await start(page, "?stickyCols=name,code&widths");
      await pressMore(page, "Name");
      await expect(
        more(page, "Name"),
        "could not check: Name's line did not open",
      ).toHaveAttribute("aria-expanded", "true");
      await expect(more(page, "Name")).toBeFocused();
      await expect(
        more(page, "Name"),
        "could not check: the line has an id",
      ).toHaveAttribute("aria-controls", /.+/);
      const line = await more(page, "Name").getAttribute("aria-controls");
      await expect(
        page.locator(`[id="${line}"]`),
        "could not check: the id is the open line's",
      ).toHaveCount(1);
      await set(page, { columnState: { hidden: [] } });
      await expect(
        more(page, "Name"),
        "could not check: the columns are still resizable",
      ).toHaveCount(0);
      await expect(page.locator(`[id="${line}"]`)).toHaveCount(0);
      await expect(chooser(page)).toBeFocused();
    });

    test("resizable: press More actions Name, the line holds only Narrower Name and Wider Name", async ({
      page,
    }) => {
      await start(page, "?stickyCols=name,code&widths");
      await pressMore(page, "Name");
      await expect(more(page, "Name")).toHaveAttribute("aria-expanded", "true");
      const line = await lineOf(page, "Name");
      await expect(line.getByRole("button")).toHaveText([
        "Narrower Name",
        "Wider Name",
      ]);
    });
  });
});
