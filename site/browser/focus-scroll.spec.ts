// After every intent focus stays in the table and the window does not scroll (spec/table.md A11Y-37, A11Y-38), on
// site/full.html at three rows a page: every filter below keeps three rows on the page (each code holds 6 of the 30
// rows; "e" in Name or in the search matches more than 3) and changes the rows shown (r1 to r3 hold no "e"), so the
// row count stays the same while new rows are drawn.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readOnce } from "./exempt.ts";
import { openPaused } from "./forced.ts";
import { openBy, settled } from "./reads.ts";

const FULL = "/full.html?pageSize=3";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const badges = (page: Page) =>
  page.getByRole("button", { name: /^Clear filter / });
const widthOf = (page: Page) =>
  page.getByRole("separator", { name: "Name width" });

// Name's text filter "e" applied and its dialog closed, so a badge and "Clear column filters" show
async function nameFiltered(page: Page): Promise<void> {
  await opened(page, "Filter Name");
  await page.getByLabel("Filter Name text").fill("e");
  await page.keyboard.press("Enter");
  await closed(page);
  await expect(badges(page), "could not check: no badge").toHaveCount(1);
}
// Code's option K-1 applied, then Code hidden in the chooser: its badge stays, and its column has no filter button,
// so a press on it moves focus to the region (FILT-50)
async function codeFilteredHidden(page: Page): Promise<void> {
  await opened(page, "Filter Code");
  await page.keyboard.press("Space");
  await closed(page);
  await chooserOpen(page);
  await page
    .getByRole("dialog", { name: "Columns" })
    .getByRole("checkbox", { name: "Code", exact: true })
    .press("Space");
  await closed(page);
  await expect(
    page.getByRole("columnheader", { name: "Code" }),
    "could not check: Code shown",
  ).toHaveCount(0);
  await expect(badges(page), "could not check: no badge").toHaveCount(1);
}
async function closed(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(page.locator(":popover-open")).toHaveCount(0);
}
// A dialog opened by its button, once its own focus has moved to its first field (FILT-12, COL-26), which comes after
// the press and would otherwise take focus from the row's control
async function opened(page: Page, name: string): Promise<void> {
  await openBy(button(page, name));
}
const chooserOpen = (page: Page) => opened(page, "Columns");

// A row of A11Y-37: the page, the state it needs, the control that acts, the intent by keyboard on the focused
// control, and the application's state that follows it
interface Intent {
  name: string;
  address?: string;
  // The loading state's "Cancel" shows at 6 seconds of the page clock (STATE-12)
  paused?: true;
  ready?: (page: Page) => Promise<unknown>;
  control: (page: Page) => Locator;
  act: (control: Locator, page: Page) => Promise<unknown>;
  follows: (page: Page) => Promise<unknown>;
  // The intent draws new rows: other rows, as many (A11Y-38's set-up), so a scroll to a row would show
  draws?: true;
  // Where the intent moves focus: A11Y-38 puts it outside the window, so a focus that scrolls would show
  lands?: (page: Page) => Locator;
}
const key =
  (name: string) =>
  (_control: Locator, page: Page): Promise<void> =>
    page.keyboard.press(name);

// "e" typed, then Enter at once, well within the field's delay, so Enter applies it; the first rows holding "e" are
// r4 "Elm", r5 "Maple" and r6 "Beech", so new rows are drawn
async function typeThenEnter(_control: Locator, page: Page): Promise<void> {
  await page.keyboard.type("e");
  await page.keyboard.press("Enter");
}
const rowsWithE = (page: Page) =>
  expect(page.locator("tbody > tr").first()).toContainText("Elm");

// The first row's intents (A11Y-17 states their scroll)
const FIRST: Intent[] = [
  {
    name: "a sort press",
    control: (page) => button(page, "Name"),
    act: key("Enter"),
    follows: (page) =>
      expect(page.getByRole("columnheader", { name: "Name" })).toHaveAttribute(
        "aria-sort",
        "ascending",
      ),
  },
  {
    name: "a pager press",
    control: (page) => button(page, "Next page"),
    act: key("Enter"),
    follows: (page) =>
      expect(button(page, "Page 2")).toHaveAttribute("aria-current", "page"),
  },
  {
    // Made by script: the keys of a closed select differ by engine (the statement says so)
    name: "a page-size choice",
    control: (page) => page.getByRole("combobox", { name: "rows per page" }),
    act: (control) => control.selectOption("30"),
    follows: (page) => expect(page.locator("tbody > tr")).toHaveCount(30),
  },
];

// The rows after the first
const LATER: Intent[] = [
  {
    name: "Enter in a text filter",
    draws: true,
    ready: (page) => opened(page, "Filter Name"),
    control: (page) => page.getByLabel("Filter Name text"),
    act: typeThenEnter,
    follows: rowsWithE,
  },
  {
    name: "a categorical option's toggle",
    draws: true,
    ready: (page) => opened(page, "Filter Code"),
    control: (page) => page.getByRole("checkbox", { name: "K-1", exact: true }),
    act: key("Space"),
    follows: (page) => expect(badges(page)).toHaveCount(1),
  },
  {
    name: "a badge press",
    draws: true,
    ready: nameFiltered,
    control: (page) => badges(page),
    act: key("Enter"),
    follows: (page) => expect(badges(page)).toHaveCount(0),
  },
  {
    name: "a badge press, its column hidden",
    draws: true,
    ready: codeFilteredHidden,
    control: (page) => badges(page),
    act: key("Enter"),
    follows: (page) => expect(badges(page)).toHaveCount(0),
  },
  {
    name: '"Clear column filters"',
    draws: true,
    ready: nameFiltered,
    control: (page) => button(page, "Clear column filters"),
    act: key("Enter"),
    follows: (page) => expect(badges(page)).toHaveCount(0),
  },
  {
    name: '"Reset table"',
    draws: true,
    ready: nameFiltered,
    control: (page) => button(page, "Reset table"),
    act: key("Enter"),
    follows: (page) => expect(badges(page)).toHaveCount(0),
  },
  {
    name: "Enter in the search field",
    draws: true,
    control: (page) =>
      page.getByRole("searchbox", { name: "Search", exact: true }),
    act: typeThenEnter,
    follows: rowsWithE,
  },
  {
    name: "a chooser checkbox",
    ready: chooserOpen,
    control: (page) =>
      page
        .getByRole("dialog", { name: "Columns" })
        .getByRole("checkbox", { name: "Date", exact: true }),
    act: key("Space"),
    follows: (page) =>
      expect(page.getByRole("columnheader", { name: "Date" })).toHaveCount(0),
  },
  {
    // Name is sticky on the full page (FULL-05), so it has no move buttons (STK-07): Code is the first that moves
    name: '"Move later Code"',
    ready: chooserOpen,
    control: (page) => button(page, "Move later Code"),
    act: key("Enter"),
    follows: (page) =>
      expect(page.getByRole("columnheader").nth(3)).toContainText("Date"),
  },
  {
    name: '"Wider Name"',
    ready: async (page) => {
      await chooserOpen(page);
      await button(page, "More actions Name").click();
    },
    control: (page) => button(page, "Wider Name"),
    act: key("Enter"),
    follows: (page) =>
      expect(widthOf(page)).not.toHaveAttribute("aria-valuenow", "150"),
  },
  {
    name: "Right on a separator",
    control: widthOf,
    act: key("ArrowRight"),
    follows: (page) =>
      expect(widthOf(page)).not.toHaveAttribute("aria-valuenow", "150"),
  },
  // The dialogs' own intents: opening moves focus to the dialog's first field (FILT-12, COL-26), Escape back to its
  // button (FILT-07, COL-27). An opened dialog is placed in the window (FILT-69, COL-40), so its field cannot be put
  // outside it: the opening rows hold only that the window does not scroll
  {
    name: "a filter button",
    control: (page) => button(page, "Filter Name"),
    act: key("Enter"),
    follows: (page) =>
      expect(page.getByLabel("Filter Name text")).toBeFocused(),
  },
  {
    name: "Escape in an open filter dialog",
    ready: (page) => opened(page, "Filter Name"),
    control: (page) => page.getByLabel("Filter Name text"),
    act: key("Escape"),
    lands: (page) => button(page, "Filter Name"),
    follows: (page) => expect(button(page, "Filter Name")).toBeFocused(),
  },
  {
    name: '"Columns"',
    control: (page) => button(page, "Columns"),
    act: key("Enter"),
    follows: (page) =>
      expect(page.locator(":popover-open input:focus")).toHaveCount(1),
  },
  {
    name: '"More actions Code"',
    ready: chooserOpen,
    control: (page) => button(page, "More actions Code"),
    act: key("Enter"),
    follows: (page) =>
      expect(button(page, "More actions Code")).toHaveAttribute(
        "aria-expanded",
        "true",
      ),
  },
  {
    name: "Escape in the open chooser",
    ready: chooserOpen,
    control: (page) =>
      page
        .getByRole("dialog", { name: "Columns" })
        .getByRole("checkbox", { name: "Date", exact: true }),
    act: key("Escape"),
    lands: (page) => button(page, "Columns"),
    follows: (page) => expect(button(page, "Columns")).toBeFocused(),
  },
  {
    name: "a row box",
    control: (page) => page.getByRole("checkbox", { name: "Select r1" }),
    act: key("Space"),
    follows: (page) =>
      expect(page.getByRole("checkbox", { name: "Select r1" })).toBeChecked(),
  },
  {
    name: "the header box",
    control: (page) =>
      page.getByRole("checkbox", { name: "Select all rows on this page" }),
    act: key("Space"),
    follows: (page) =>
      expect(
        page.getByRole("checkbox", { name: "Select all rows on this page" }),
      ).toBeChecked(),
  },
  {
    name: "a details button",
    control: (page) => button(page, "Details for r1"),
    act: key("Enter"),
    follows: (page) =>
      expect(button(page, "Details for r1")).toHaveAttribute(
        "aria-expanded",
        "true",
      ),
  },
  // The page's "Cancel" and "Try again" change nothing (FULL-07): the state stays
  {
    name: '"Cancel" while loading',
    address: "/full.html?status=loading",
    paused: true,
    ready: (page) => page.clock.runFor(6000),
    control: (page) => button(page, "Cancel"),
    act: key("Enter"),
    follows: (page) => expect(button(page, "Cancel")).toBeVisible(),
  },
  {
    name: '"Try again" in the stopped state',
    address: "/full.html?status=stopped",
    control: (page) => button(page, "Try again"),
    act: key("Enter"),
    follows: (page) => expect(button(page, "Try again")).toBeVisible(),
  },
];

// Opens the row's page, brings it to the state it needs and focuses its control without scrolling
async function start(page: Page, intent: Intent): Promise<Locator> {
  const address = intent.address ?? FULL;
  if (intent.paused) await openPaused(page, address);
  else await page.goto(address);
  await expect(page.getByRole("table")).toBeVisible();
  await intent.ready?.(page);
  const control = intent.control(page);
  await expect(control, "could not check: no control").toBeVisible();
  return control;
}

async function act(page: Page, intent: Intent, control: Locator) {
  await control.evaluate((element: HTMLElement) =>
    element.focus({ preventScroll: true }),
  );
  await expect(control).toBeFocused();
  await intent.act(control, page);
  await intent.follows(page);
  // Under the paused clock frames run only as the clock does
  await (intent.paused ? page.clock.runFor(50) : settled(page));
}

// @spec("A11Y-37")
test.describe("A11Y-37, after every intent focus is on the control that acted or inside the component", () => {
  for (const intent of [...FIRST, ...LATER])
    test(intent.name, async ({ page }) => {
      const control = await start(page, intent);
      const acted = await control.elementHandle();
      await act(page, intent, control);
      const where = await page.evaluate((element) => {
        const active = document.activeElement;
        return active === element
          ? "the control"
          : active !== null && document.querySelector(".sdt")?.contains(active)
            ? "inside"
            : (active?.tagName ?? "none");
      }, acted);
      expect(["the control", "inside"]).toContain(where);
    });
});

// @spec("A11Y-38")
test.describe("A11Y-38, the intents after A11Y-37's first row do not scroll the window", () => {
  for (const intent of LATER)
    test(intent.name, async ({ page }) => {
      const control = await start(page, intent);
      // Mid-page with room both ways, and no scroll anchoring to hide or cause a scroll
      await page.evaluate(() => {
        document.documentElement.style.overflowAnchor = "none";
        for (const end of ["prepend", "append"] as const) {
          const room = document.createElement("div");
          room.style.height = "3000px";
          document.body[end](room);
        }
      });
      // The control at the window's lower edge, so whatever focus or a scroll would move to after it in the document
      // lies below the window
      await control.evaluate((element) => {
        const box = element.getBoundingClientRect();
        scrollBy(0, box.bottom - innerHeight + 1);
      });
      await (intent.paused ? page.clock.runFor(50) : settled(page));
      // An open dialog flips above its button near the window's edge and scrolls inside: its control into view again
      await control.evaluate((element) =>
        element.scrollIntoView({ block: "nearest" }),
      );
      await (intent.paused ? page.clock.runFor(50) : settled(page));
      await expect(
        control,
        "could not check: control not in view",
      ).toBeInViewport();
      if (intent.lands) {
        // Just past the window's edge on its side of the control, the control still in view
        const lands = intent.lands(page);
        const target = await lands.elementHandle();
        await control.evaluate((element, other) => {
          const box = element.getBoundingClientRect();
          const away = (other as Element).getBoundingClientRect();
          scrollBy(
            0,
            away.top >= box.bottom
              ? away.top - innerHeight - 1
              : away.bottom + 1,
          );
        }, target);
        await (intent.paused ? page.clock.runFor(50) : settled(page));
        await expect(
          lands,
          "could not check: focus lands in view",
        ).not.toBeInViewport();
        await expect(
          control,
          "could not check: control not in view",
        ).toBeInViewport();
      }
      await expect
        .poll(
          () =>
            page.evaluate(() =>
              Math.min(
                scrollY,
                document.documentElement.scrollHeight - innerHeight - scrollY,
              ),
            ),
          "could not check: not mid-page",
        )
        .toBeGreaterThan(1000);
      // A row drawn anew lies outside the window, so a scroll to it would move the window
      const rows = page.locator("tbody > tr");
      const shown = () => rows.allInnerTexts();
      const drawn = intent.draws ? await shown() : [];
      if (intent.draws)
        await expect(
          rows.first(),
          "could not check: the first row in view",
        ).not.toBeInViewport();
      const scroll = () => page.evaluate(() => [scrollX, scrollY]);
      const before = await scroll();
      await page.evaluate(() => {
        const win = window as unknown as { __scrolls: number };
        win.__scrolls = 0;
        addEventListener("scroll", () => (win.__scrolls += 1));
      });
      await act(page, intent, control);
      if (intent.draws)
        await expect(async () => {
          const now = await shown();
          expect(now, "could not check: another row count").toHaveLength(
            drawn.length,
          );
          expect(now[0], "could not check: no new rows").not.toBe(drawn[0]);
        }).toPass({ timeout: 5_000 });
      // Read once after act()'s barrier (two frames, or the paused clock's runFor): a poll would pass a scroll that
      // comes back
      await expect(readOnce(scroll)).resolves.toEqual(before);
      await expect(
        readOnce(() =>
          page.evaluate(
            () => (window as unknown as { __scrolls: number }).__scrolls,
          ),
        ),
      ).resolves.toBe(0);
    });
});
