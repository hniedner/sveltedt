// The sort statements that need a real engine (spec/table.md section 7), against site/sort.html and, with no token
// defined, site/sort-plain.html.
import { expect, test, type Page } from "@playwright/test";
import { readOnce } from "./exempt.ts";
import {
  axeClean,
  expectNoToken,
  expectRing,
  ring,
  settled,
  tabKey,
  visibleNow,
} from "./reads.ts";
import { pressTab } from "./tab-walk.ts";

type Order = { id: string; direction: "asc" | "desc" }[];
type SortWindow = Window & {
  __sorts: Order[];
  __table: { set(props: object): void };
};

// "code asc, name desc" as the order the table takes
const parse = (text: string): Order =>
  text === ""
    ? []
    : text.split(", ").map((entry) => {
        const [id = "", direction] = entry.split(" ");
        return { id, direction: direction === "desc" ? "desc" : "asc" };
      });
const set = (page: Page, props: object) =>
  page.evaluate(
    (next) => (window as unknown as SortWindow).__table.set(next),
    props,
  );
const sorts = (page: Page) =>
  page.evaluate(() => (window as unknown as SortWindow).__sorts);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const newRows = Array.from({ length: 25 }, (_, index) => {
  const n = String(index + 1).padStart(2, "0");
  return { id: `n${n}`, code: `N${n}`, name: `New ${n}`, region: "North" };
});

async function start(
  page: Page,
  order: string,
  path = "/sort.html",
): Promise<void> {
  await page.goto(path);
  await set(page, { sort: parse(order) });
  await expect(button(page, "Name")).toBeVisible();
  // A test's first reading is the settled page. A new sort empties the live count for A11Y-05's 400 ms, so the wait is
  // for the sort on screen, then for the count: view.svelte.ts's LiveCount empties it (an `$effect.pre`) before the
  // markup takes the sort, so a count read after the sort is on screen is not the one before it. The empty window is
  // not waited for: a slow runner can spend it before the first poll
  const [first] = parse(order);
  if (first !== undefined)
    await expect(page.locator("th[aria-sort]").first()).toHaveAttribute(
      "aria-sort",
      first.direction === "asc" ? "ascending" : "descending",
    );
  await expect(page.locator('[aria-live="polite"]:not([role])')).toHaveText(
    /rows? displayed$/,
  );
}

// A frame later, so a second emit of the same press would have arrived
const frame = (page: Page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));

async function focus(page: Page, name: string): Promise<void> {
  await button(page, name).focus();
  await expect(button(page, name)).toBeFocused();
}

async function press(page: Page, name: string, key: string): Promise<void> {
  await focus(page, name);
  await page.keyboard.press(key);
  await frame(page);
}

// Exactly the given emits: the first matching read, then a frame, then one read again (a poll would miss a second emit)
async function emitted(page: Page, orders: string[]): Promise<void> {
  const expected = orders.map(parse);
  await expect.poll(() => sorts(page)).toEqual(expected);
  await frame(page);
  await expect(readOnce(() => sorts(page))).resolves.toEqual(expected);
}

// Tab on from where focus is (the region may come first) until the button has it
async function tabTo(
  page: Page,
  name: string,
  browserName: string,
): Promise<void> {
  const tab = tabKey(browserName);
  for (let i = 0; i < 4; i++) {
    if (await button(page, name).evaluate((b) => b === document.activeElement))
      break;
    await pressTab(page, tab, name);
  }
  await expect(button(page, name)).toBeFocused();
}

// @spec("SORT-02")
test.describe("SORT-02, Shift+Enter and Shift+Space rows", () => {
  const rows = [
    ["code asc", "code asc, name asc"],
    ["code asc, name asc", "code asc, name desc"],
    ["code asc, name desc", "code asc"],
    ["name asc, code asc", "name desc, code asc"],
    ["name desc, code asc", "code asc"],
    ["", "name asc"],
  ] as const;
  for (const [before, after] of rows)
    for (const key of ["Shift+Enter", "Shift+Space"])
      test(`${key} on Name with [${before}] emits once [${after}]`, async ({
        page,
      }) => {
        await start(page, before);
        await press(page, "Name", key);
        await emitted(page, [after]);
      });
  // The Shift of a key press is spent by its click: a scripted click after it (assistive technology) has no Shift
  test("a scripted click after a Shift+Enter emits as a press without Shift", async ({
    page,
  }) => {
    await start(page, "code asc");
    await press(page, "Name", "Shift+Enter");
    await button(page, "Name").evaluate((b: HTMLElement) => b.click());
    await emitted(page, ["code asc, name asc", "name asc"]);
  });

  // The order [code asc] below tells a press with Shift ([code asc, name asc]) from one without ([name asc])
  test("Shift+Space, focus moved away by script, keys up, then a scripted click emits without Shift", async ({
    page,
  }) => {
    await start(page, "code asc");
    await focus(page, "Name");
    await page.keyboard.down("Shift");
    await page.keyboard.down("Space");
    await focus(page, "Code");
    await page.keyboard.up("Space");
    await page.keyboard.up("Shift");
    await button(page, "Name").evaluate((b: HTMLElement) => b.click());
    await emitted(page, ["name asc"]);
  });

  // From the order [code asc]: Name focused, Shift and Space down, then Shift up while Space is still down
  async function shiftUpWhileSpaceDown(page: Page): Promise<void> {
    await start(page, "code asc");
    await focus(page, "Name");
    await page.keyboard.down("Shift");
    await page.keyboard.down("Space");
    await page.keyboard.up("Shift");
  }

  // Firefox also clicks on Space's keyup after the mouse click; Chromium and WebKit do not (measured, five runs in
  // each engine). That second click has no Shift either.
  test("Shift released while Space is held, then a mouse click on Name, emits without Shift", async ({
    page,
    browserName,
  }) => {
    await shiftUpWhileSpaceDown(page);
    await button(page, "Name").click();
    await page.keyboard.up("Space");
    await emitted(
      page,
      browserName === "firefox" ? ["name asc", "name asc"] : ["name asc"],
    );
  });

  test("Shift held at the Space keydown decides, also when Shift is released before Space comes up", async ({
    page,
  }) => {
    await shiftUpWhileSpaceDown(page);
    await page.keyboard.up("Space");
    await emitted(page, ["code asc, name asc"]);
  });

  // The mirror: Chromium and WebKit give Space's click the Shift held at its keyup, Firefox does not
  test("Shift pressed after the Space keydown and held at its keyup emits without Shift", async ({
    page,
  }) => {
    await start(page, "code asc");
    await focus(page, "Name");
    await page.keyboard.down("Space");
    await page.keyboard.down("Shift");
    await page.keyboard.up("Space");
    await page.keyboard.up("Shift");
    await emitted(page, ["name asc"]);
  });
});

// @spec("SORT-03")
test.describe("SORT-03, Enter and Space rows", () => {
  for (const key of ["Enter", "Space"])
    test(`${key} on the focused Name button emits exactly one onsort`, async ({
      page,
    }) => {
      await start(page, "");
      await press(page, "Name", key);
      await emitted(page, ["name asc"]);
    });
});

// @spec("SORT-11")
test.describe("SORT-11, focus stays after Enter", () => {
  const ordered = { sort: parse("name asc"), rows: newRows };
  // Each step with what must be on screen once the table has taken it, checked before focus
  const busy = (page: Page, value: string) =>
    expect(page.locator("table")).toHaveAttribute("aria-busy", value);
  const nameAscending = (page: Page) =>
    expect(page.locator('th[aria-sort="ascending"]')).toContainText("Name");
  const arrived = async (page: Page) => {
    await expect(page.getByRole("cell", { name: "New 01" })).toBeVisible();
    await nameAscending(page);
  };
  type Step = [object, (page: Page) => Promise<void>];
  const steps: Record<string, Step[]> = {
    "busy, then the new order and rows": [
      [{ busy: true }, (page) => busy(page, "true")],
      [
        { ...ordered, busy: false },
        async (page) => {
          await arrived(page);
          await busy(page, "false");
        },
      ],
    ],
    "loading, then the new order and rows": [
      [{ status: "loading" }, (page) => busy(page, "true")],
      [{ ...ordered, status: "ready" }, arrived],
    ],
    "loading, then failed": [
      [{ status: "loading" }, (page) => busy(page, "true")],
      [
        { status: "failed" },
        (page) => expect(page.getByRole("alert")).toBeVisible(),
      ],
    ],
    "the new order, then the rows": [
      [{ sort: ordered.sort }, nameAscending],
      [{ rows: newRows }, arrived],
    ],
  };
  for (const [name, taken] of Object.entries(steps))
    test(name, async ({ page }) => {
      await start(page, "");
      await press(page, "Name", "Enter");
      await expect.poll(() => sorts(page)).toHaveLength(1);
      for (const [step, took] of taken) {
        await set(page, step);
        await took(page);
        await expect(button(page, "Name")).toBeFocused();
        await expect(page.locator("table")).toHaveCount(1);
      }
    });
});

// @spec("SORT-18")
test("SORT-18: hovering or focusing a sort button makes nothing appear", async ({
  page,
  browserName,
}) => {
  await start(page, "code asc, name desc");
  const before = await visibleNow(page);
  expect(before.elements.length).toBeGreaterThan(0);
  // Nothing may appear: each read is taken once, after two frames for a hover or focus style to apply
  for (const name of ["Code", "Name", "Region"]) {
    await button(page, name).hover();
    await settled(page);
    await expect(readOnce(() => visibleNow(page))).resolves.toEqual(before);
    await tabTo(page, name, browserName);
    await settled(page);
    await expect(readOnce(() => visibleNow(page))).resolves.toEqual(before);
  }
});

// Tab to "Name" and read its ring, unsorted and sorted (it is the second key of [code asc, name desc])
async function nameRing(
  page: Page,
  browserName: string,
  order: string,
  path?: string,
): Promise<void> {
  await start(page, order, path);
  if (path !== undefined) await expectNoToken(page);
  const unfocused = await ring(button(page, "Name"));
  await tabTo(page, "Name", browserName);
  await expectRing(button(page, "Name"), unfocused);
}

// SORT-20's states; SORT-21 runs them again with no token defined, and SORT-19 and SORT-22 read the ring in each
const axeOrders = ["", "code asc, name desc"];

// @spec("SORT-19")
test.describe("SORT-19, a sort button focused by keyboard shows a visible focus indicator", () => {
  for (const order of axeOrders)
    test(`order [${order}]`, async ({ page, browserName }) => {
      await nameRing(page, browserName, order);
    });
});

// The three sort buttons in the analysed HTML: each its label, then its mark, hidden from assistive technology
const BUTTONS =
  /Code<span[^>]*aria-hidden="true"[^>]*>.*?<\/span>\s*<\/button>.*Name<span[^>]*aria-hidden="true"[^>]*>.*?<\/span>\s*<\/button>.*Region<span[^>]*aria-hidden="true"[^>]*>.*?<\/span>\s*<\/button>/s;

// @spec("SORT-20")
test.describe("SORT-20, axe on the sort controls", () => {
  for (const order of axeOrders)
    test(`three sortable columns, order [${order}]`, async ({
      page,
    }, testInfo) => {
      await start(page, order);
      const results = await axeClean(page, testInfo);
      // Analysed, not skipped: button-name passed on the three sort buttons, each its label and its mark (THEME-30)
      const named = results.passes.find((rule) => rule.id === "button-name");
      const html = named?.nodes.map((node) => node.html).join("");
      expect(html).toMatch(BUTTONS);
      // The name is the content: an aria-label on a sort button would show in the analysed HTML (SORT-09)
      expect(html).not.toContain("aria-label");
    });
});

// @spec("SORT-21")
test.describe("SORT-21, axe on the sort controls with no --sdt-* property defined", () => {
  for (const order of axeOrders)
    test(`three sortable columns, order [${order}]`, async ({
      page,
    }, testInfo) => {
      await start(page, order, "/sort-plain.html");
      await expectNoToken(page);
      const results = await axeClean(page, testInfo, "color-contrast");
      // Checked on the sort buttons themselves, not only on other text of the table
      const contrast = results.passes.find((r) => r.id === "color-contrast");
      const html = contrast?.nodes.map((node) => node.html).join("");
      expect(html).toMatch(BUTTONS);
    });
});

// @spec("SORT-22")
test.describe("SORT-22, with no --sdt-* property defined a sort button focused by keyboard shows a visible focus indicator", () => {
  for (const order of axeOrders)
    test(`order [${order}]`, async ({ page, browserName }) => {
      await nameRing(page, browserName, order, "/sort-plain.html");
    });
});
