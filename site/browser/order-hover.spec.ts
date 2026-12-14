// The full page's Tab order with every feature on (spec/table.md A11Y-54) and what its controls show on hover or focus
// (A11Y-55), on site/full.html at three rows a page (spec/site.md FULL-01, FULL-04, FULL-07).
import { expect, test, type Locator, type Page } from "./fixture.ts";
import { open } from "./csp.ts";
import { tabKey, visibleNow } from "./reads.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const checkbox = (page: Page, name: string) =>
  page.getByRole("checkbox", { name, exact: true });
const separator = (page: Page, name: string) =>
  page.getByRole("separator", { name, exact: true });

// The page with its rows drawn, focus on its heading before the component, the pointer outside it
async function start(page: Page, address: string): Promise<void> {
  await open(page, address);
  await expect(page.locator("table tbody tr")).not.toHaveCount(0);
  await page.locator("h1").click();
  await page.mouse.move(0, 0);
}

// Name's text "e" applied and its dialog closed, so a badge and "Clear column filters" show; rows r4 to r6
async function nameFiltered(page: Page): Promise<void> {
  await button(page, "Filter Name").click();
  await page.getByLabel("Filter Name text").fill("e");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.locator(":popover-open")).toHaveCount(0);
  await expect(
    button(page, "Clear filter Name: contains “e”"),
    "could not check: no badge",
  ).toBeVisible();
  await expect(page.locator("tbody > tr").first()).toContainText("Elm");
  // The live count after its delay (A11Y-05, A11Y-53), so it is there before any read
  await expect(page.locator(".sdt [aria-live=polite]")).toContainText(
    "Showing 1 to 3 of 18 rows",
  );
  await page.locator("h1").click();
  await page.mouse.move(0, 0);
}

const bar = (page: Page, filtered: boolean): Locator[] => [
  button(page, "Clear selection"),
  page.getByRole("searchbox", { name: "Search", exact: true }),
  ...(filtered ? [button(page, "Clear filter Name: contains “e”")] : []),
  page.getByRole("combobox", { name: "Dates", exact: true }),
  ...(filtered ? [button(page, "Clear column filters")] : []),
  button(page, "Reset table"),
  button(page, "Columns"),
];
const header = (page: Page): Locator[] => [
  checkbox(page, "Select all rows on this page"),
  ...["Name", "Code"].flatMap((label) => [
    button(page, label),
    button(page, `Filter ${label}`),
    separator(page, `${label} width`),
  ]),
  button(page, "Date"),
  separator(page, "Date width"),
];
const row = (page: Page, id: string, cells: boolean): Locator[] => [
  checkbox(page, `Select ${id}`),
  button(page, `Details for ${id}`),
  ...(cells
    ? [
        page.getByRole("link", { name: `Open ${id}`, exact: true }),
        button(page, `Actions for ${id}`),
      ]
    : []),
];

// @spec("A11Y-54")
test.describe("A11Y-54, on the full page the Tab order reaches the component's stops in their reading order", () => {
  const rows: {
    name: string;
    address: string;
    ready?: (page: Page) => Promise<void>;
    stops: (page: Page) => Locator[];
  }[] = [
    {
      name: "three rows a page, Name's text applied",
      address: "/full.html?pageSize=3",
      ready: nameFiltered,
      stops: (page) => [
        ...bar(page, true),
        ...header(page),
        ...["r4", "r5", "r6"].flatMap((id) => row(page, id, false)),
      ],
    },
    {
      name: "three rows a page, nothing applied",
      address: "/full.html?pageSize=3",
      stops: (page) => [
        ...bar(page, false),
        ...header(page),
        ...["r1", "r2", "r3"].flatMap((id) => row(page, id, true)),
      ],
    },
    {
      name: "the stopped state",
      address: "/full.html?pageSize=3&status=stopped",
      stops: (page) => [
        ...bar(page, false),
        ...header(page),
        button(page, "Try again"),
      ],
    },
  ];
  for (const { name, address, ready, stops } of rows)
    test(name, async ({ page, browserName }) => {
      await start(page, address);
      await ready?.(page);
      const sequence = [
        page.getByRole("link", { name: "Skip past table", exact: true }),
        ...stops(page),
      ];
      for (const [index, stop] of sequence.entries()) {
        await page.keyboard.press(tabKey(browserName));
        await expect(stop, `stop ${index + 1}`).toBeFocused();
      }
      // The next Tab leaves the component
      await page.keyboard.press(tabKey(browserName));
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              document.activeElement !== null &&
              document.activeElement !== document.body &&
              !document.querySelector(".sdt")?.contains(document.activeElement),
          ),
        )
        .toBe(true);
    });
});

// Every control, grip and separator of the part, in document order: what the pointer can rest on. The skip link is
// clipped to a point until focused (A11Y-46)
const HOVERED =
  ":is(a[href], button, input, select, [role=separator], .sdt-grip):not(.sdt-skip):visible";

// @spec("A11Y-55")
test.describe("A11Y-55, hovering or focusing a control of the later groups makes nothing appear", () => {
  const parts: {
    name: string;
    // The part's root, and what opens it
    part: (page: Page) => Locator;
    opens?: string;
  }[] = [
    {
      name: "the component, no dialog open",
      part: (page) => page.locator(".sdt"),
    },
    {
      name: "Name's filter dialog",
      part: (page) => page.getByRole("dialog", { name: "Name filter" }),
      opens: "Filter Name",
    },
    {
      name: "Code's filter dialog",
      part: (page) => page.getByRole("dialog", { name: "Code filter" }),
      opens: "Filter Code",
    },
    {
      name: "the column chooser",
      part: (page) => page.getByRole("dialog", { name: "Columns" }),
      opens: "Columns",
    },
  ];
  for (const { name, part, opens } of parts)
    test(name, async ({ page, browserName }) => {
      await start(page, "/full.html?pageSize=3");
      await nameFiltered(page);
      if (opens !== undefined) {
        await button(page, opens).click();
        await expect(
          page.locator(":popover-open input:focus"),
          "could not check: the dialog did not open",
        ).toHaveCount(1);
      }
      const root = part(page);
      // A closed dialog's controls are not visible, so the component's part holds none of them
      const targets = root.locator(HOVERED);
      const count = await targets.count();
      expect(count, "could not check: nothing to hover").toBeGreaterThan(0);
      const before = await visibleNow(page);
      for (let index = 0; index < count; index++) {
        const target = targets.nth(index);
        await target.hover();
        await expect
          .poll(() => target.evaluate((element) => element.matches(":hover")), {
            message: `could not check: control ${index + 1} is not hovered`,
          })
          .toBe(true);
        await expect
          .poll(() => visibleNow(page), {
            message: `after hovering control ${index + 1}`,
          })
          .toEqual(before);
      }
      await page.mouse.move(0, 0);
      // Focus by keyboard: from the heading through the component, or from the dialog's first field through its stops
      // (the next Tab out would close it, FILT-20)
      if (opens === undefined) await page.locator("h1").click();
      const stops = await root.evaluate(
        (element) =>
          [
            ...element.querySelectorAll<HTMLElement>(
              "a[href], button, input, select, [tabindex]",
            ),
          ].filter(
            (stop) =>
              stop.tabIndex >= 0 &&
              !(stop as HTMLButtonElement).disabled &&
              stop.checkVisibility(),
          ).length,
      );
      for (let step = opens === undefined ? 0 : 1; step < stops; step++) {
        await page.keyboard.press(tabKey(browserName));
        await expect
          .poll(
            () =>
              root.evaluate((element) =>
                element.contains(document.activeElement),
              ),
            { message: `could not check: stop ${step + 1} is not in the part` },
          )
          .toBe(true);
        // The component's first stop is the skip link, which shows while focused (A11Y-46)
        if (opens === undefined && step === 0) {
          await expect(
            page.getByRole("link", { name: "Skip past table" }),
          ).toBeFocused();
          continue;
        }
        await expect
          .poll(() => visibleNow(page), {
            message: `after focusing stop ${step + 1}`,
          })
          .toEqual(before);
      }
    });
});
