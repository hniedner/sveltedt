// The statements that hold in every state of the table (spec/table.md: A11Y-06, and THEME-44 in the compact view),
// against site/table.html and site/table-plain.html. The states are the rows of A11Y-06's table; the real clock runs,
// so "loading" is read before or after the progress indicator and the still-loading text, which A11Y-25 owns.
import { expect, test, type Page } from "@playwright/test";
import { open } from "./csp.ts";
import { readOnce } from "./exempt.ts";
import {
  axeClean,
  expectNoToken,
  expectRing,
  ring,
  settled,
  tabKey,
} from "./reads.ts";
import type { TableWindow } from "./reads.ts";
import { compact, compactOn, SETS } from "./view-checks.ts";

const exportButton = (page: Page) =>
  page.getByRole("button", { name: "Export", exact: true });

interface State {
  name: string;
  query: string;
  width?: number;
  // The state draws no table: the invalid-input alert stands in its place
  noTable?: true;
  // Waits for what the state shows, so the state is drawn before anything is read
  drawn(page: Page, browserName: string): Promise<void>;
}

// Tab from "Export" to the region, polled since the observer that makes it a stop runs after the first frame
const focusRegion = (page: Page, browserName: string) =>
  expect
    .poll(
      async () => {
        await exportButton(page).focus();
        await page.keyboard.press(tabKey(browserName));
        return page.evaluate(() =>
          document.activeElement?.getAttribute("role"),
        );
      },
      { message: "could not check: the region holds no focus" },
    )
    .toBe("region");

const states: State[] = [
  {
    name: "loading",
    query: "?status=loading",
    drawn: (page) => expect(page.getByRole("status")).toContainText("Loading"),
  },
  {
    name: "failed",
    query: "?status=failed",
    drawn: (page) => expect(page.getByRole("alert")).toContainText("could not"),
  },
  {
    name: "ready, no rows",
    query: "?rows=0",
    drawn: (page) => expect(page.getByText("No data.")).toBeVisible(),
  },
  {
    name: "ready, 25 rows with a link",
    query: "?link",
    drawn: (page) =>
      expect(page.getByRole("link", { name: "Open Item 25" })).toBeVisible(),
  },
  {
    name: "ready, 25 rows, busy",
    query: "?busy",
    drawn: (page) => expect(page.locator('[aria-busy="true"]')).toHaveCount(1),
  },
  {
    name: "30 columns, region focused",
    query: "?cols=30",
    width: 600,
    drawn: focusRegion,
  },
  {
    name: "the invalid-input alert, with a heading and actions",
    query: "?status=bogus&heading",
    noTable: true,
    drawn: async (page) => {
      await expect(page.getByRole("alert")).toContainText("cannot be shown");
      await expect(
        page.getByRole("link", { name: "All orders" }),
      ).toBeVisible();
      await expect(exportButton(page)).toBeVisible();
    },
  },
];

// Opens the page in the state and checks that it is drawn and that the window and the region, if the state draws one,
// are at scroll 0. The window is tall enough for 25 rows: a shorter one makes the browser scroll the window by 24 px to
// the region it focuses (measured in Chromium and WebKit)
async function show(
  page: Page,
  browserName: string,
  path: string,
  state: State,
  view = "",
): Promise<void> {
  await page.setViewportSize({ width: state.width ?? 1280, height: 1200 });
  await open(page, `${path}${state.query}${view && `&${view}`}`);
  await state.drawn(page, browserName);
  await expect
    .poll(
      () =>
        page.evaluate(() => [
          scrollX,
          scrollY,
          document.querySelector('[role="region"]')?.scrollLeft ?? 0,
        ]),
      "could not check: not at scroll 0",
    )
    .toEqual([0, 0, 0]);
}

// Each state in the default view with each example token set and with none (PRD section 4.3), the contrast rule
// required to pass; the precondition is the set on the page's root
// @spec("A11Y-06")
test.describe("A11Y-06, axe finds no serious or critical violation in any state", () => {
  for (const tokens of SETS)
    for (const state of states)
      test(`the ${tokens} set: ${state.name}`, async ({
        page,
        browserName,
      }, testInfo) => {
        await show(page, browserName, "/table.html", state, `tokens=${tokens}`);
        await expect
          .poll(
            () =>
              page.evaluate(
                () => document.documentElement.dataset.theme ?? "none",
              ),
            { message: "could not check: not the set's tokens" },
          )
          .toBe(tokens);
        await axeClean(page, testInfo, "color-contrast");
      });
});

// The compact view of each set on A11Y-06's page (VIEW-06), the contrast rule required to pass. The alert state draws
// no table, so its precondition is the token set on the page; the others' is the compact table (`compactOn`). No
// column sorts here and the pointer rests outside, so `orderColumn` and `hover` paint nothing
// @spec("THEME-44")
test.describe("THEME-44, the same in the compact view with each token set", () => {
  for (const tokens of SETS)
    for (const state of states)
      test(`the ${tokens} set: ${state.name}`, async ({
        page,
        browserName,
      }, testInfo) => {
        await show(page, browserName, "/table.html", state, compact(tokens));
        if (state.noTable) {
          await expect
            .poll(
              () =>
                page.evaluate(
                  () => document.documentElement.dataset.theme ?? "none",
                ),
              "could not check: not the set's tokens",
            )
            .toBe(tokens);
          await expect(page.getByRole("table")).toHaveCount(0);
        } else await compactOn(page, tokens);
        await axeClean(page, testInfo, "color-contrast");
      });
});

// @spec("THEME-03")
test.describe("THEME-03, the same with no --sdt-* property defined", () => {
  for (const state of states)
    test(state.name, async ({ page, browserName }, testInfo) => {
      await show(page, browserName, "/table-plain.html", state);
      await expectNoToken(page);
      await axeClean(page, testInfo, "color-contrast");
    });
});

// @spec("THEME-06")
test("THEME-06: with no --sdt-* property defined the focused region shows a visible focus indicator", async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 600, height: 720 });
  await open(page, "/table-plain.html?cols=30");
  const region = page.getByRole("region", { name: "Orders table" });
  await expect(region).toBeVisible();
  await expectNoToken(page);
  const unfocused = await ring(region);
  await focusRegion(page, browserName);
  await expectRing(region, unfocused);
});

// @spec("FOOT-03")
test("FOOT-03: mounting, new rows, state changes and unmounting leave the window where it was", async ({
  page,
}) => {
  await open(page, "/table.html?long&rows=20&link");
  const where = () => page.evaluate(() => [scrollX, scrollY]);
  await page.evaluate(() => scrollTo(0, 1200));
  await expect.poll(where, "could not check: not at 1200").toEqual([0, 1200]);
  const tbl = page.getByRole("table");
  const busy = page.locator('[aria-busy="true"]');
  const first = page.getByRole("link", { name: "Open Beta" });
  // Each step with what shows it happened; every set gives the rows a new generation (g2 after the first step)
  const steps: [string, object, (gen: number) => Promise<void>][] = [
    ["mount", { mounted: true }, () => expect(tbl).toBeVisible()],
    [
      "new rows",
      { rows: 20 },
      (g) => expect(first).toHaveAttribute("href", `#g${g}-r01`),
    ],
    [
      "loading",
      { status: "loading" },
      () => expect(page.getByRole("status")).toContainText("Loading"),
    ],
    ["ready", { status: "ready" }, () => expect(busy).toHaveCount(0)],
    ["busy", { busy: true }, () => expect(busy).toHaveCount(1)],
    ["not busy", { busy: false }, () => expect(busy).toHaveCount(0)],
    ["unmount", { mounted: false }, () => expect(tbl).toHaveCount(0)],
  ];
  for (const [index, [step, props, took]] of steps.entries()) {
    await page.evaluate(
      (next) => (window as unknown as TableWindow).__table.set(next),
      props,
    );
    await took(index + 2).catch((cause: unknown) => {
      throw new Error(`could not check: ${step} did not happen`, { cause });
    });
    // Read once after two frames: a poll would pass a scroll that comes back
    await settled(page);
    await expect(readOnce(where), `after ${step}`).resolves.toEqual([0, 1200]);
  }
});
