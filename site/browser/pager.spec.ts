// The pager statements about speed, focus, scroll and look that need a real engine, against
// site/pager.html and, with no token defined, site/pager-plain.html: a test passes the consumer's steps through
// window.__pager and reads the emits from window.__pages and window.__sizes.
import {
  expect,
  test,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { readOnce } from "./exempt.ts";
import {
  alphaOf,
  axeClean,
  expectNoToken,
  expectRing,
  ring,
  settled,
  tabKey,
  visibleNow,
} from "./reads.ts";
import { pressTab } from "./tab-walk.ts";

type PagerWindow = Window & {
  __pages: number[];
  __sizes: number[];
  __pager: { set(props: object): void };
};

const set = (page: Page, props: object) =>
  page.evaluate(
    (next) => (window as unknown as PagerWindow).__pager.set(next),
    props,
  );
const pages = (page: Page) =>
  page.evaluate(() => (window as unknown as PagerWindow).__pages);
const sizes = (page: Page) =>
  page.evaluate(() => (window as unknown as PagerWindow).__sizes);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Items pages" });

async function start(
  page: Page,
  props: object,
  path = "/pager.html",
): Promise<void> {
  await page.goto(path);
  await set(page, props);
  await expect(nav(page)).toBeVisible();
}

// Focus the button, press Enter, and read exactly the given emits: the first matching read, then two frames, then a
// plain read again
async function enter(page: Page, name: string, emits: number[]): Promise<void> {
  await button(page, name).focus();
  await expect(button(page, name)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => pages(page)).toEqual(emits);
  await settled(page);
  await expect(readOnce(() => pages(page))).resolves.toEqual(emits);
}

// @spec("PAGE-03")
test("PAGE-03: the places of 2^53 - 1 pages show within one second of the mount", async ({
  page,
}) => {
  await page.goto("/pager.html?unmounted");
  await expect(nav(page)).toHaveCount(0);
  // Measured in the page, from the mount call until the last place is in the tree and not hidden by CSS (checked once a
  // frame, before paint); a pager that visits every page blocks the mount call itself, so the elapsed time includes
  // it, and a page blocked for good fails at the test's timeout
  const elapsed = await page.evaluate(
    () =>
      new Promise<number>((done) => {
        const started = performance.now();
        (window as unknown as PagerWindow).__pager.set({
          offset: 0,
          limit: 1,
          total: Number.MAX_SAFE_INTEGER,
          mounted: true,
        });
        const check = () => {
          const last = document.querySelector(
            '[aria-label="Page 9,007,199,254,740,991"]',
          );
          const passed = performance.now() - started;
          if (last?.checkVisibility() || passed > 1000) done(passed);
          else requestAnimationFrame(check);
        };
        check();
      }),
  );
  expect(elapsed).toBeLessThanOrEqual(1000);
  await expect(button(page, "Page 9,007,199,254,740,991")).toHaveText(
    "9,007,199,254,740,991",
  );
});

// @spec("PAGE-21")
test.describe("PAGE-21, focus stays on the step button pressed with Enter", () => {
  // Offset before, the button, the new offset (null: none), whether the button is aria-disabled before and after
  const rows = [
    [30, "Next page", 40, false, false],
    [80, "Next page", 90, false, true],
    [30, "First page", 0, false, true],
    [90, "Next page", null, true, true],
  ] as const;
  for (const [before, name, after, disabledBefore, disabled] of rows)
    test(`offset ${before}, Enter on ${name}`, async ({ page }) => {
      await start(page, { offset: before, limit: 10, total: 95 });
      await expect(button(page, name)).toHaveAttribute(
        "aria-disabled",
        String(disabledBefore),
      );
      await enter(page, name, after === null ? [] : [after]);
      if (after !== null) {
        await set(page, { offset: after });
        await expect(button(page, `Page ${after / 10 + 1}`)).toHaveAttribute(
          "aria-current",
          "page",
        );
      }
      await expect(button(page, name)).toBeFocused();
      await expect(button(page, name)).toHaveAttribute(
        "aria-disabled",
        String(disabled),
      );
    });
});

// @spec("PAGE-06")
test("PAGE-06: a focused page number keeps focus when a new offset moves it", async ({
  page,
}) => {
  await start(page, { offset: 30, limit: 10, total: 200 });
  const numbers = () => nav(page).getByRole("button", { name: /^Page / });
  await expect(numbers()).toHaveText(["1", "2", "3", "4", "5", "20"]);
  await expect(nav(page).getByText("…")).toHaveCount(1);
  // The button's place on screen: its left edge
  const place = (name: string) =>
    button(page, name).evaluate((b) => b.getBoundingClientRect().left);
  const before = await place("Page 5");
  await enter(page, "Page 5", [40]);
  await set(page, { offset: 40 });
  await expect(numbers()).toHaveText(["1", "4", "5", "6", "20"]);
  await expect(nav(page).getByText("…")).toHaveCount(2);
  await expect
    .poll(() => place("Page 5"), {
      message: "could not check: Page 5 did not move",
    })
    .not.toBe(before);
  await expect(button(page, "Page 5")).toBeFocused();
});

// @spec("PAGE-45")
test.describe("PAGE-45, a focused page number the next props remove hands focus to a page button", () => {
  for (const [name, next, focused] of [
    ["the total ends before it", { offset: 190, total: 150 }, "Page 15"],
    [
      "the total ends before it and the offset lands on the last page",
      { offset: 140, total: 150 },
      "Page 15",
    ],
  ] as const)
    test(name, async ({ page }) => {
      await start(page, { offset: 180, limit: 10, total: 200 });
      await enter(page, "Page 20", [190]);
      await set(page, next);
      await expect(button(page, "Page 20")).toHaveCount(0);
      await expect(button(page, focused)).toBeFocused();
    });
});

test("PAGE-45: a hand-off already made does not take focus back after the user moved on", async ({
  page,
}) => {
  await start(page, { offset: 180, limit: 10, total: 200 });
  await enter(page, "Page 20", [190]);
  await set(page, { offset: 190, total: 150 });
  await expect(button(page, "Page 15")).toBeFocused();
  // The user moves focus out of the pager; a later change of the words must not pull it back
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await expect(page.locator("body")).toBeFocused();
  await set(page, { messages: { firstPage: "Erste Seite" } });
  await expect(button(page, "Erste Seite")).toBeVisible();
  await settled(page);
  await expect(button(page, "Page 15")).not.toBeFocused();
});

test("PAGE-45: with focus outside the pager, neither the mount nor props that remove a page number move it", async ({
  page,
}) => {
  await start(page, { offset: 180, limit: 10, total: 200 });
  await expect(page.locator("body")).toBeFocused();
  await set(page, { offset: 190, total: 150 });
  await expect(button(page, "Page 20")).toHaveCount(0);
  await settled(page);
  await expect(page.locator("body")).toBeFocused();
});

// @spec("PAGE-23")
test("PAGE-23: the page-size select keeps focus once the consumer passes the new limit and offset", async ({
  page,
}) => {
  await start(page, { offset: 50, limit: 25, total: 300, sizes: [10, 25, 50] });
  const select = page.getByRole("combobox", { name: "rows per page" });
  await select.focus();
  await expect(select).toBeFocused();
  await select.selectOption("50");
  await expect.poll(() => sizes(page)).toEqual([50]);
  await expect(select).toBeFocused();
  await set(page, { limit: 50, offset: 0 });
  await expect(button(page, "Page 1")).toHaveAttribute("aria-current", "page");
  await expect(select).toBeFocused();
  await expect(select).toHaveValue("50");
});

// @spec("PAGE-22")
test("PAGE-22: PageSize alone shows the old size again after a choice, until the consumer passes the new one", async ({
  page,
}) => {
  await page.goto("/pager.html?part=size");
  await set(page, { limit: 10, sizes: [10, 25, 50] });
  const select = page.getByRole("combobox", { name: "rows per page" });
  await select.selectOption("50");
  await expect.poll(() => sizes(page)).toEqual([50]);
  await settled(page);
  await expect(select).toHaveValue("10");
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await set(page, { limit: 50 });
  await expect(select).toHaveValue("50");
});

// @spec("PAGE-24")
test.describe("PAGE-24, the page-size select's name is visible text", () => {
  for (const word of ["rows per page", "Zeilen"])
    test(`"${word}"`, async ({ page }) => {
      await start(page, {
        limit: 25,
        total: 300,
        sizes: [10, 25, 50],
        messages: word === "Zeilen" ? { sizeLabel: word } : {},
      });
      await expect(
        page.getByRole("combobox", { name: word, exact: true }),
      ).toBeVisible();
      // The label holds the text and the select; its own text node is read below
      const holder = nav(page).locator("label");
      await expect(holder).toHaveCount(1);
      const read = await holder.evaluate((element) => {
        const pager = element.closest("nav");
        // The label's own text, without the select it also holds
        const text = [...element.childNodes].find(
          (node) =>
            node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
        );
        const range = document.createRange();
        if (text) range.selectNodeContents(text);
        const glyphs = range.getBoundingClientRect();
        const inside = (box: DOMRect, outer: DOMRect | undefined) =>
          outer !== undefined &&
          box.left >= outer.left &&
          box.right <= outer.right &&
          box.top >= outer.top &&
          box.bottom <= outer.bottom;
        const viewport = new DOMRect(0, 0, innerWidth, innerHeight);
        const pagerBox = pager?.getBoundingClientRect();
        const box = element.getBoundingClientRect();
        // The label and every ancestor up to the nav: none clips it, makes it transparent or hides it. Not read: other
        // ways to paint nothing (a transparent text fill, a filter, a mask)
        const chain: Element[] = [];
        for (let el: Element | null = element; el; el = el.parentElement) {
          chain.push(el);
          if (el === pager) break;
        }
        const hiders = chain.flatMap((el) => {
          const style = getComputedStyle(el);
          return [
            ["auto", ""].includes(style.clip) ? [] : [`clip on ${el.tagName}`],
            style.clipPath === "none" ? [] : [`clip-path on ${el.tagName}`],
            Number(style.opacity) > 0 ? [] : [`opacity on ${el.tagName}`],
            style.visibility === "visible"
              ? []
              : [`visibility on ${el.tagName}`],
          ].flat();
        });
        return {
          text: text?.textContent?.trim(),
          textWidth: glyphs.width,
          labelInViewport: inside(box, viewport),
          labelInPager: inside(box, pagerBox),
          textInViewport: inside(glyphs, viewport),
          textInPager: inside(glyphs, pagerBox),
          wideEnough: box.width >= glyphs.width,
          hiders,
          color: getComputedStyle(element).color,
        };
      });
      expect(read.text).toBe(word);
      expect(
        read.textWidth,
        "could not check: the text has no width",
      ).toBeGreaterThan(0);
      expect(read).toMatchObject({
        labelInViewport: true,
        labelInPager: true,
        textInViewport: true,
        textInPager: true,
        wideEnough: true,
        hiders: [],
      });
      expect(alphaOf(read.color)).toBeGreaterThan(0);
    });
});

// @spec("PAGE-33")
test("PAGE-33: mounting the pager, a new offset and unmounting leave the window where it was", async ({
  page,
}) => {
  await page.goto("/pager.html?long");
  const where = () => page.evaluate(() => [scrollX, scrollY]);
  await page.evaluate(() => scrollTo(0, 1200));
  await expect
    .poll(where, { message: "could not check: not at 1200" })
    .toEqual([0, 1200]);
  // Every scroll event from here on (after the frames that deliver the event of the scroll to 1200): catches a smooth
  // or late scroll, and one that comes back to 1200
  await settled(page);
  await page.evaluate(() => {
    const win = window as unknown as { __scrolls: number };
    win.__scrolls = 0;
    addEventListener("scroll", () => (win.__scrolls += 1));
  });
  const scrolls = () =>
    page.evaluate(() => (window as unknown as { __scrolls: number }).__scrolls);
  const steps: [object, () => Promise<void>][] = [
    [{ mounted: true }, () => expect(button(page, "Page 1")).toBeVisible()],
    [
      { offset: 40 },
      () =>
        expect(button(page, "Page 5")).toHaveAttribute("aria-current", "page"),
    ],
    [{ mounted: false }, () => expect(nav(page)).toHaveCount(0)],
  ];
  for (const [step, took] of steps) {
    await set(page, step);
    await took();
    await settled(page);
    await expect(readOnce(where)).resolves.toEqual([0, 1200]);
    await expect(readOnce(scrolls)).resolves.toBe(0);
  }
});

// The pager of PAGE-28, PAGE-29 and PAGE-30: 20 pages on page 11, with sizes; its controls in Tab order are the
// page-size select, "First page", "Previous page", the five page numbers 1, 10, 11, 12 and 20, "Next page" and
// "Last page"
const page11 = { offset: 100, limit: 10, total: 200, sizes: [10, 25, 50] };
const controls = (page: Page) => nav(page).locator("select, button");
const select = (page: Page) =>
  page.getByRole("combobox", { name: "rows per page" });

// Tab from where focus is until the target has it; at most one press per control of the pager
async function tabTo(
  page: Page,
  target: Locator,
  browserName: string,
): Promise<void> {
  for (let i = 0; i < 12; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) break;
    await pressTab(page, tabKey(browserName), "the pager's control");
  }
  await expect(target).toBeFocused();
}

// @spec("PAGE-28")
test("PAGE-28: hovering or focusing a control of the pager makes nothing appear", async ({
  page,
  browserName,
}) => {
  await start(page, page11);
  await expect(controls(page)).toHaveCount(10);
  const before = await visibleNow(page);
  expect(
    before.elements.length,
    "could not check: nothing is visible",
  ).toBeGreaterThan(0);
  // Nothing appeared: read once, after the frames in which a hover or focus style would have shown
  const unchanged = async (message: string) => {
    await settled(page);
    await expect(
      readOnce(() => visibleNow(page)),
      message,
    ).resolves.toEqual(before);
  };
  for (let index = 0; index < 10; index++) {
    const control = controls(page).nth(index);
    await control.hover();
    await expect
      .poll(() => control.evaluate((el) => el.matches(":hover")), {
        message: `could not check: control ${index + 1} is not hovered`,
      })
      .toBe(true);
    await unchanged(`after hovering control ${index + 1}`);
    // Focus alone: the mouse leaves the pager first (the page's top left corner is the heading's margin)
    await page.mouse.move(0, 0);
    await unchanged(`after moving the mouse off control ${index + 1}`);
    await tabTo(page, control, browserName);
    await unchanged(`after focusing control ${index + 1}`);
  }
});

// PAGE-29's rows (the page numbers: the current page 11 and page 12); PAGE-35 runs them again with no token defined.
// Each row: its name, the pager's props, the control, and the control's aria-disabled (null: a page number or the
// select, which have none)
const ringRows = [
  ...[
    "First page",
    "Previous page",
    "Page 11",
    "Page 12",
    "Next page",
    "Last page",
  ].map((name) => ({
    row: `${name} on page 11`,
    props: page11,
    control: (page: Page) => button(page, name),
    disabled: name.startsWith("Page") ? null : "false",
  })),
  ...["First page", "Previous page"].map((name) => ({
    row: `${name} on page 1`,
    props: { ...page11, offset: 0 },
    control: (page: Page) => button(page, name),
    disabled: "true",
  })),
  {
    row: "the page-size select",
    props: page11,
    control: select,
    disabled: null,
  },
];

// Tab to the row's control and read its ring; with a path, on that page after checking no token is defined
async function expectPagerRing(
  page: Page,
  browserName: string,
  row: (typeof ringRows)[number],
  path?: string,
): Promise<void> {
  await start(page, row.props, path);
  if (path !== undefined) await expectNoToken(page, "main");
  const control = row.control(page);
  if (row.disabled !== null)
    await expect(control).toHaveAttribute("aria-disabled", row.disabled);
  const unfocused = await ring(control);
  await tabTo(page, control, browserName);
  await expectRing(control, unfocused);
}

// @spec("PAGE-29")
test.describe("PAGE-29, a control of the pager focused by keyboard shows a visible focus indicator", () => {
  for (const row of ringRows)
    test(row.row, async ({ page, browserName }) => {
      await expectPagerRing(page, browserName, row);
    });
});

// PAGE-30's states, on the pager page (the site's Tailwind with its Preflight, no token defined); PAGE-34 runs them
// again on the page with the package stylesheet alone. The alert is PAGE-16's, for a total of -1. Each state names the
// passes that show axe analysed the pager's own controls: per rule, the patterns its passed nodes' HTML must match
// (contrast on a page number: axe reported no contrast pass on a step button, whose only text is an aria-hidden glyph)
const axeStates: {
  state: string;
  props: object;
  alert: boolean;
  passes: Record<string, RegExp[]>;
}[] = [
  {
    state: "20 pages on page 11, with sizes",
    props: page11,
    alert: false,
    passes: {
      "button-name": [/aria-label="First page"/, /aria-label="Page 12"/],
      "color-contrast": [/aria-label="Page 12"/, /<select/],
    },
  },
  {
    state: "total 0",
    props: { offset: 0, limit: 10, total: 0 },
    alert: false,
    passes: { "color-contrast": [/Showing 0 to 0 of 0 rows/] },
  },
  {
    state: "the alert of PAGE-16",
    props: { total: -1 },
    alert: true,
    passes: { "color-contrast": [/role="alert"/] },
  },
];

// Show the state at scroll 0: the nav, or the alert and no nav
async function showState(
  page: Page,
  state: (typeof axeStates)[number],
  path?: string,
): Promise<void> {
  await page.goto(path ?? "/pager.html");
  await set(page, state.props);
  if (state.alert) {
    await expect(page.getByRole("alert")).toHaveText(
      "Page navigation cannot be shown.",
    );
    await expect(nav(page)).toHaveCount(0);
  } else await expect(nav(page)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => [scrollX, scrollY]), {
      message: "could not check: not at scroll 0",
    })
    .toEqual([0, 0]);
}

// The component's own nodes: the pager's nav, or its alert
const PAGER = '.sdt-pager, [role="alert"]';

// axe as A11Y-06 runs it, and the state's passes on the pager's own controls
async function expectAxe(
  page: Page,
  testInfo: TestInfo,
  state: (typeof axeStates)[number],
): Promise<void> {
  const results = await axeClean(page, testInfo, "color-contrast", PAGER);
  for (const [rule, patterns] of Object.entries(state.passes)) {
    const html = results.passes
      .filter((r) => r.id === rule)
      .flatMap((r) => r.nodes.map((node) => node.html))
      .join("\n");
    for (const pattern of patterns)
      expect(
        html,
        `could not check: ${rule} did not pass on ${pattern}`,
      ).toMatch(pattern);
  }
}

// @spec("PAGE-30")
test.describe("PAGE-30, axe finds no serious or critical violation in any state of the pager", () => {
  for (const state of axeStates)
    test(state.state, async ({ page }, testInfo) => {
      await showState(page, state);
      await expectAxe(page, testInfo, state);
    });
});

// @spec("PAGE-34")
test.describe("PAGE-34, the same with no --sdt-* property defined", () => {
  for (const state of axeStates)
    test(state.state, async ({ page }, testInfo) => {
      await showState(page, state, "/pager-plain.html");
      await expectNoToken(page, "main");
      await expectAxe(page, testInfo, state);
    });
});

// @spec("PAGE-35")
test.describe("PAGE-35, with no --sdt-* property defined a control of the pager focused by keyboard shows a visible focus indicator", () => {
  for (const row of ringRows)
    test(row.row, async ({ page, browserName }) => {
      await expectPagerRing(page, browserName, row, "/pager-plain.html");
    });
});
