// The slow-load statements that need an engine (spec/table.md sections 2 and 3, and THEME-15), against site/slow.html
// and site/slow-plain.html, which defines no token. The clock is Playwright's, paused before the page loads: page time
// moves only by runFor, so "6000 ms" is exact.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readOnce } from "./exempt.ts";
import { axeClean, expectNoToken, tabKey } from "./reads.ts";
import {
  CANCEL_GOES,
  cancelGoes,
  drawn,
  focusIt,
  named,
  open,
  rows25,
  scrolls,
  scrollPast,
  set,
  table,
  type SlowWindow,
} from "./slow-page.ts";

const calls = (page: Page) =>
  page.evaluate(() => (window as unknown as SlowWindow).__calls);

// The x, y, width and height of the region and of the paragraph after the table
const boxes = async (page: Page) => {
  const read = (locator: Locator) =>
    locator.evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [x, y, width, height];
    });
  return {
    region: await read(page.getByRole("region", { name: "Orders table" })),
    after: await read(page.getByText("After the table.")),
  };
};
// 5 s on: "Still loading" and "Cancel" are in, and the boxes are still `first`
async function stillLoadingHolds(
  page: Page,
  first: Awaited<ReturnType<typeof boxes>>,
): Promise<void> {
  await page.clock.runFor(5000);
  await expect(page.getByRole("status")).toContainText("Still loading");
  await expect(named(page, "Cancel")).toBeVisible();
  await expect(readOnce(() => boxes(page))).resolves.toEqual(first);
}
const indicator = (page: Page) => page.locator("[data-sdt-progress]");

// For each element whose own text holds `words` and whose box is wider and higher than 1 px, not clipped to less: whether
// it lies inside the table. Not clipped to less: no `clip-path` or `clip` on it or an ancestor, and its box cut by the
// box of each ancestor with an overflow rule is still wider and higher than 1 px (any clip only lowers the count)
const visibleCopies = (page: Page, words: string) =>
  page.evaluate((text) => {
    const seen = (el: Element): boolean => {
      let { left, right, top, bottom } = el.getBoundingClientRect();
      for (let at: Element | null = el; at; at = at.parentElement) {
        const style = getComputedStyle(at);
        if (style.clipPath !== "none" || style.clip !== "auto") return false;
        if (at !== el && style.overflow !== "visible") {
          const box = at.getBoundingClientRect();
          left = Math.max(left, box.left);
          right = Math.min(right, box.right);
          top = Math.max(top, box.top);
          bottom = Math.min(bottom, box.bottom);
        }
      }
      return right - left > 1 && bottom - top > 1;
    };
    const own = (el: Element): string =>
      Array.from(el.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent)
        .join("");
    return Array.from(document.body.querySelectorAll("*"))
      .filter((el) => own(el).includes(text) && seen(el))
      .map((el) => el.closest("table") !== null);
  }, words);

// The page mounted `ready` with 25 rows, nothing loading, and drawn so; `more` adds to its query
async function openReady(
  page: Page,
  path = "/slow.html",
  more = "",
): Promise<void> {
  await open(page, `${path}?status=ready${more}`);
  await set(page, { rows: rows25 });
  await drawn(page, "ready");
  await expect(table(page)).toHaveAttribute("aria-busy", "false");
}
// Sets `busy` and checks the table says so
async function setBusy(page: Page, busy: boolean): Promise<void> {
  await set(page, { busy });
  await expect(table(page)).toHaveAttribute("aria-busy", String(busy));
}

// The row the consumer's page at the peer floor (CON-49) does not run: its slow route has no `stickyHeader`
const STICKY_CANCEL: [string, string, object] = [
  "status 'ready' with 25 rows, stickyHeader on",
  "ready",
  { status: "ready", rows: rows25, stickyHeader: true },
];

// @spec("A11Y-28")
test.describe("A11Y-28", () => {
  for (const [title, state, props] of [...CANCEL_GOES, STICKY_CANCEL])
    test(`moves focus to the table without scrolling when a focused Cancel goes: the consumer passes ${title}`, async ({
      page,
    }) => {
      await open(page);
      await cancelGoes(page, state, props);
    });
});

// @spec("A11Y-30")
test.describe("A11Y-30", () => {
  const consumer: [string, string, string, object][] = [
    ["stopped", "loading", "loading", { status: "loading" }],
    ["failed", "loading", "loading", { status: "loading" }],
    [
      "stopped",
      "ready with 25 rows",
      "ready",
      { status: "ready", rows: rows25 },
    ],
  ];
  for (const [before, title, state, props] of consumer)
    test(`moves focus to the table without scrolling when a focused Try again goes: status '${before}', the consumer passes ${title}`, async ({
      page,
    }) => {
      await open(page);
      await set(page, { status: before });
      await drawn(page, before);
      const retry = named(page, "Try again");
      await expect(retry).toBeVisible();
      await focusIt(retry);
      await scrollPast(page);
      await page.keyboard.press("Enter");
      await expect.poll(async () => (await calls(page)).retry).toBe(1);
      const scrolled = await scrolls(page);
      await set(page, props);
      await drawn(page, state);
      await expect(retry).toHaveCount(0);
      await expect(table(page)).toBeFocused();
      await afterFrames(page);
      await expect(readOnce(() => scrolls(page))).resolves.toEqual(scrolled);
    });
});

// @spec("STATE-18")
test.describe("STATE-18, one key press on Cancel or Try again emits its callback once", () => {
  // Enter and Space, since an engine makes the click of each key itself; the click rows run in the component test
  for (const key of ["Enter", "Space"])
    for (const [button, status, own, other] of [
      ["Cancel", "loading", "cancel", "retry"],
      ["Try again", "stopped", "retry", "cancel"],
    ] as const)
      test(`${key} on a focused ${button} (status '${status}') emits ${own} once and not ${other}`, async ({
        page,
      }) => {
        await open(page);
        if (status === "loading") await page.clock.runFor(6000);
        else {
          await set(page, { status });
          await drawn(page, status);
        }
        const control = named(page, button);
        await expect(control).toBeVisible();
        await focusIt(control);
        await page.keyboard.press(key);
        // A second call would come within these frames
        await afterFrames(page);
        await expect(readOnce(() => calls(page))).resolves.toEqual({
          cancel: 0,
          retry: 0,
          [own]: 1,
        });
      });
});

// The focused element's text with its white space collapsed, or "body" when nothing is focused
const focused = (page: Page) =>
  page.evaluate(() =>
    document.activeElement === document.body
      ? "body"
      : (document.activeElement?.textContent ?? "").replace(/\s+/g, " ").trim(),
  );
const exportButton = (page: Page) => named(page, "Export");

// A focus move deferred to a timer or a frame runs only when the paused clock moves: this runs it past both. A move
// deferred by more than 50 ms is not seen (a stated limit)
const afterFrames = (page: Page) => page.clock.runFor(50);

// From the start of the page (nothing focused), in a table that fits its viewport, each Tab press reaches the element
// whose text is the next of `names`
async function tabFromStart(
  page: Page,
  browserName: string,
  names: string[],
): Promise<void> {
  await expect
    .poll(() => focused(page), { message: "could not check: not at the start" })
    .toBe("body");
  const fits = await page
    .getByRole("region", { name: "Orders table" })
    .evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
    );
  expect(fits, "could not check: the region scrolls").toBe(true);
  for (const [press, name] of names.entries()) {
    await page.keyboard.press(tabKey(browserName));
    await expect
      .poll(() => focused(page), { message: `Tab press ${press + 1}` })
      .toBe(name);
  }
}

// @spec("A11Y-24")
test.describe("A11Y-24", () => {
  for (const status of ["stopped", "failed"])
    test(`Tab reaches Try again after the actions: status '${status}', a table that fits its viewport`, async ({
      page,
      browserName,
    }) => {
      await open(page, `/slow.html?status=${status}`);
      await drawn(page, status);
      await expect(named(page, "Try again")).toBeVisible();
      await tabFromStart(page, browserName, [
        "Skip past table",
        "All orders",
        "Export",
        "Try again",
      ]);
    });
});

// @spec("A11Y-31")
test.describe("A11Y-31", () => {
  test("Tab reaches Cancel after the actions and before the controls in the cells: status 'ready', rows Beta and Gamma, busy true, at 6000 ms", async ({
    page,
    browserName,
  }) => {
    await open(page, "/slow.html?status=ready");
    await set(page, {
      rows: [
        { id: "b", name: "Beta" },
        { id: "g", name: "Gamma" },
      ],
    });
    await expect(page.getByRole("link", { name: "Open Gamma" })).toBeVisible();
    await setBusy(page, true);
    await page.clock.runFor(6000);
    await expect(named(page, "Cancel")).toBeVisible();
    await tabFromStart(page, browserName, [
      "Skip past table",
      "All orders",
      "Export",
      "Cancel",
      "Open Beta",
      "Open Gamma",
    ]);
  });
});

// A11Y-31's "before the region": a table of fourteen columns scrolls sideways, so its region is a Tab stop (A11Y-12)
test("A11Y-31: Tab reaches Cancel before the region when the region is a Tab stop", async ({
  page,
  browserName,
}) => {
  await open(page, "/slow.html?status=ready&cols=14");
  await set(page, {
    rows: [
      { id: "b", name: "Beta" },
      { id: "g", name: "Gamma" },
    ],
  });
  await expect(page.getByRole("link", { name: "Open Gamma" })).toBeVisible();
  await setBusy(page, true);
  await page.clock.runFor(6000);
  await expect(named(page, "Cancel")).toBeVisible();
  const region = page.getByRole("region", { name: "Orders table" });
  await expect
    .poll(() => region.evaluate((el) => el.tabIndex >= 0), {
      message: "could not check: the region is no Tab stop",
    })
    .toBe(true);
  await expect
    .poll(() => focused(page), { message: "could not check: not at the start" })
    .toBe("body");
  for (const name of ["Skip past table", "All orders", "Export", "Cancel"]) {
    await page.keyboard.press(tabKey(browserName));
    await expect.poll(() => focused(page), { message: name }).toBe(name);
  }
  await page.keyboard.press(tabKey(browserName));
  await expect(region).toBeFocused();
});

// @spec("A11Y-27")
test.describe("A11Y-27", () => {
  test("Cancel takes no focus when it appears: Export focused at 5000 ms", async ({
    page,
  }) => {
    await open(page);
    await page.clock.runFor(5000);
    await expect(named(page, "Cancel")).toHaveCount(0);
    await exportButton(page).focus();
    await expect(exportButton(page)).toBeFocused();
    await page.clock.runFor(1000);
    await expect(named(page, "Cancel")).toBeVisible();
    await afterFrames(page);
    await expect(exportButton(page)).toBeFocused();
  });

  test("Cancel takes no focus when it appears: nothing focused", async ({
    page,
  }) => {
    await open(page);
    await page.clock.runFor(5000);
    await expect(named(page, "Cancel")).toHaveCount(0);
    await page.clock.runFor(1000);
    await expect(named(page, "Cancel")).toBeVisible();
    await afterFrames(page);
    await expect(readOnce(() => focused(page))).resolves.toBe("body");
  });
});

// @spec("A11Y-29")
test.describe("A11Y-29", () => {
  const rows: [string, ...string[]][] = [
    ["loading", "stopped"],
    ["stopped", "loading", "failed"],
  ];
  for (const [first, ...steps] of rows)
    test(`Try again takes no focus when it appears or returns: status '${[first, ...steps].join("', then '")}'`, async ({
      page,
    }) => {
      await open(page, `/slow.html?status=${first}`);
      // Try again is shown in each stopped or failed step and gone in each loading one, so it appears or returns
      const shown = async (status: string) => {
        await drawn(page, status);
        await expect(named(page, "Try again")).toHaveCount(
          status === "loading" ? 0 : 1,
        );
      };
      await shown(first);
      await exportButton(page).focus();
      await expect(exportButton(page)).toBeFocused();
      for (const status of steps) {
        await set(page, { status });
        await shown(status);
        await afterFrames(page);
        await expect(exportButton(page)).toBeFocused();
      }
    });
});

// The states of A11Y-25 and THEME-15, each with the button it shows, opened on `path` and drawn
type SlowState = [string, string, (page: Page, path: string) => Promise<void>];
const slowStates: SlowState[] = [
  [
    "status 'loading' at 6000 ms",
    "Cancel",
    async (page, path) => {
      await open(page, path);
      await page.clock.runFor(6000);
      await expect(indicator(page)).toHaveCount(1);
      await expect(page.getByRole("status")).toContainText("Still loading");
      await expect(named(page, "Cancel")).toBeVisible();
    },
  ],
  [
    "status 'ready', 25 rows, busy true at 6000 ms",
    "Cancel",
    async (page, path) => {
      await openReady(page, path);
      await setBusy(page, true);
      await page.clock.runFor(6000);
      await expect(page.getByRole("status")).toContainText("Still loading");
      await expect(named(page, "Cancel")).toBeVisible();
    },
  ],
  ...["stopped", "failed"].map((status): SlowState => [
    `status '${status}'`,
    "Try again",
    async (page, path) => {
      await open(page, `${path}?status=${status}`);
      await drawn(page, status);
      await expect(named(page, "Try again")).toBeVisible();
    },
  ]),
];
// At scroll 0, and the page's clock running again: axe waits on timers, which the paused clock never fires. Nothing of
// these states changes after 6000 ms (the last of the slow-load times), so the running clock leaves them as drawn
const readyForAxe = async (page: Page) => {
  await page.clock.resume();
  await expect
    .poll(() => scrolls(page), { message: "could not check: not at scroll 0" })
    .toEqual({ x: 0, y: 0, left: 0, top: 0 });
};

// @spec("A11Y-25")
test.describe("A11Y-25, axe finds no serious or critical violation in the slow-load states", () => {
  for (const [name, , show] of slowStates)
    test(name, async ({ page }, testInfo) => {
      await show(page, "/slow.html");
      await readyForAxe(page);
      await axeClean(page, testInfo);
    });
});

// @spec("THEME-15")
test.describe("THEME-15, the same with no --sdt-* property defined", () => {
  for (const [name, button, show] of slowStates)
    test(name, async ({ page }, testInfo) => {
      await show(page, "/slow-plain.html");
      await readyForAxe(page);
      await expectNoToken(page);
      const results = await axeClean(page, testInfo, "color-contrast");
      // The reason names the two buttons: the contrast rule must have passed on the one this state shows
      const passed = await named(page, button).evaluate(
        (el, targets) => targets.some((t) => document.querySelector(t) === el),
        (
          results.passes.find((rule) => rule.id === "color-contrast")?.nodes ??
          []
        ).map((node) => String(node.target[0])),
      );
      expect(passed, `could not check: no contrast pass on ${button}`).toBe(
        true,
      );
    });
});

// @spec("STATE-15")
test.describe("STATE-15", () => {
  test("moves nothing when the indicator, the still-loading text and Cancel appear: mounted with status 'loading'", async ({
    page,
  }) => {
    await open(page);
    await page.clock.runFor(500);
    await expect(indicator(page)).toHaveCount(0);
    await expect(page.getByRole("status")).toContainText("Loading data…");
    const first = await boxes(page);
    await page.clock.runFor(500);
    await expect(indicator(page)).toHaveCount(1);
    await expect(readOnce(() => boxes(page))).resolves.toEqual(first);
    await stillLoadingHolds(page, first);
  });

  test("moves nothing from the first busy until the answer: mounted with status 'ready' and 25 rows, busy from 100 ms to 7100 ms", async ({
    page,
  }) => {
    await openReady(page);
    await page.clock.runFor(100);
    await setBusy(page, true);
    await expect(indicator(page)).toHaveCount(0);
    const first = await boxes(page);
    await page.clock.runFor(1000);
    await expect(indicator(page)).toHaveCount(1);
    await expect(readOnce(() => boxes(page))).resolves.toEqual(first);
    await stillLoadingHolds(page, first);
    await page.clock.runFor(1000);
    await setBusy(page, false);
    await expect(indicator(page)).toHaveCount(0);
    await expect(page.getByRole("status")).not.toContainText("Still loading");
    await expect(named(page, "Cancel")).toHaveCount(0);
    // Read at 7150 ms: the frames after `busy false` have run, so a late move would show
    await afterFrames(page);
    await expect(readOnce(() => boxes(page))).resolves.toEqual(first);
  });

  test("moves the region down by the failed notice's height: mounted with status 'loading', status 'failed' from 6000 ms", async ({
    page,
  }) => {
    await open(page);
    await page.clock.runFor(6000);
    await expect(named(page, "Cancel")).toBeVisible();
    const first = await boxes(page);
    await set(page, { status: "failed" });
    await drawn(page, "failed");
    await expect(indicator(page)).toHaveCount(0);
    await expect(named(page, "Cancel")).toHaveCount(0);
    const notice = await page
      .getByRole("alert")
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(notice).toBeGreaterThan(0);
    const after = await boxes(page);
    expect(after.region[1] - first.region[1]).toBeCloseTo(notice, 1);
  });
});

// @spec("STATE-16")
test.describe("STATE-16", () => {
  test("keeps the indicator, the still-loading text and Cancel off the region and the controls, in the viewport: 30 columns in 600 px, busy, region scrolled to its right end, at 6000 ms", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 600, height: 720 });
    await openReady(page, "/slow.html", "&cols=30");
    await setBusy(page, true);
    // The region scrolled to its right end, and it did scroll: the table is wider than the region
    const scroll = await page
      .getByRole("region", { name: "Orders table" })
      .evaluate((region) => {
        region.scrollLeft = region.scrollWidth;
        return {
          left: region.scrollLeft,
          end: region.scrollWidth - region.clientWidth,
        };
      });
    expect(
      scroll.left,
      "could not check: the region does not scroll",
    ).toBeGreaterThan(0);
    expect(scroll.left).toBeGreaterThanOrEqual(scroll.end - 1);
    await page.clock.runFor(6000);
    await expect(indicator(page)).toHaveCount(1);
    await expect(page.getByRole("status")).toContainText("Still loading");
    await expect(named(page, "Cancel")).toBeVisible();
    // Playwright's clock does not move the document timeline (see `seek`): the indicator's 5 s of motion, which end at
    // 6000 ms, are ended here, so its box is the full one it rests at
    await indicator(page).evaluate((bar) => {
      for (const animation of bar.getAnimations()) animation.finish();
    });
    // For each of the three, its box and the boxes of its descendants, text included, as [left, top, right, bottom];
    // and the boxes of the region, "All orders" and "Export"
    const read = await page.evaluate(() => {
      const edges = (box: DOMRect) => [
        box.left,
        box.top,
        box.right,
        box.bottom,
      ];
      const own = (el: Element | null | undefined) => {
        if (!el) throw new Error("an element of the page is missing");
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_ALL);
        const all: number[][] = [];
        for (let node: Node | null = el; node; node = walker.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(node);
          const rect =
            node instanceof Element
              ? node.getBoundingClientRect()
              : range.getBoundingClientRect();
          // A descendant with no box (a comment, collapsed white space) has nothing to overlap
          if (node === el || rect.width > 0 || rect.height > 0)
            all.push(edges(rect));
        }
        return all;
      };
      const status = document.querySelector('[role="status"]');
      const span = Array.from(status?.querySelectorAll("span") ?? []).find(
        (el) => el.textContent.includes("Still loading"),
      );
      const buttons = Array.from(document.querySelectorAll("button"));
      const button = (name: string) =>
        buttons.find((b) => b.textContent.trim() === name);
      const link = Array.from(document.querySelectorAll("a")).find(
        (a) => a.textContent.trim() === "All orders",
      );
      const box = (el: Element | null | undefined) => {
        if (!el) throw new Error("an element of the page is missing");
        return edges(el.getBoundingClientRect());
      };
      const region = document.querySelector('[role="region"]');
      if (!region) throw new Error("no region on the page");
      return {
        moving: {
          indicator: own(document.querySelector("[data-sdt-progress]")),
          "still-loading text": own(span),
          Cancel: own(button("Cancel")),
        },
        fixed: {
          region: box(region),
          "All orders": box(link),
          Export: box(button("Export")),
        },
        width: document.documentElement.clientWidth,
        scrolled: region.scrollLeft - (region.scrollWidth - region.clientWidth),
      };
    });
    // Still at its right end when the boxes are read, in a viewport no wider than the example's
    expect(read.scrolled).toBeGreaterThanOrEqual(-1);
    expect(read.width).toBeGreaterThan(500);
    expect(read.width).toBeLessThanOrEqual(600);
    const meets = (a: number[], b: number[]) =>
      a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    for (const [name, boxes] of Object.entries(read.moving)) {
      expect(boxes[0][2] - boxes[0][0], `${name} has no width`).toBeGreaterThan(
        1,
      );
      expect(
        boxes[0][3] - boxes[0][1],
        `${name} has no height`,
      ).toBeGreaterThan(1);
      for (const one of boxes) {
        for (const [other, fixed] of Object.entries(read.fixed))
          expect(meets(one, fixed), `${name} overlaps ${other}`).toBe(false);
        expect(
          one[0],
          `${name} starts left of the viewport`,
        ).toBeGreaterThanOrEqual(0);
        expect(
          one[2],
          `${name} ends right of the viewport`,
        ).toBeLessThanOrEqual(read.width);
      }
    }
  });
});

// @spec("FOOT-03")
test.describe("FOOT-03", () => {
  test("leaves the window where it was through the indicator, the still-loading text with Cancel, stopped and failed with Try again", async ({
    page,
  }) => {
    await open(page);
    // The window scrolled 300 px past the paragraph after the table, room for the failed notice and the stopped row
    // the steps add: every control of the component stays above the viewport, so a move to any of them would show
    await page.evaluate(() => {
      const after = Array.from(document.querySelectorAll("p")).find(
        (p) => p.textContent === "After the table.",
      );
      if (!after) throw new Error("no paragraph after the table");
      window.scrollTo(0, scrollY + after.getBoundingClientRect().top + 300);
    });
    const where = () => page.evaluate(() => [scrollX, scrollY]);
    const above = () =>
      page.evaluate(
        () => document.querySelector(".sdt")?.getBoundingClientRect().bottom,
      );
    const first = await where();
    // Each step with what shows it happened
    const steps: [string, () => Promise<void>][] = [
      [
        "the indicator",
        async () => {
          await page.clock.runFor(1000);
          await expect(indicator(page)).toHaveCount(1);
        },
      ],
      [
        "the still-loading text with Cancel",
        async () => {
          await page.clock.runFor(5000);
          await expect(page.getByRole("status")).toContainText("Still loading");
          await expect(named(page, "Cancel")).toHaveCount(1);
        },
      ],
      ...["stopped", "failed"].map((status): [string, () => Promise<void>] => [
        `${status} with Try again`,
        async () => {
          await set(page, { status });
          await drawn(page, status);
          await expect(named(page, "Try again")).toHaveCount(1);
        },
      ]),
    ];
    for (const [step, took] of steps) {
      await took();
      await afterFrames(page);
      await expect(readOnce(where), `after ${step}`).resolves.toEqual(first);
      await expect
        .poll(above, { message: `could not check: ${step} is in view` })
        .toBeLessThan(0);
    }
  });
});

// @spec("STATE-29")
test.describe("STATE-29", () => {
  test("keeps no empty line above the region until the first load: status 'ready' with 25 rows, never loading or busy", async ({
    page,
  }) => {
    await openReady(page);
    await expect(page.getByRole("status")).toHaveText("");
    const gap = () =>
      page.getByRole("status").evaluate((status) => {
        const region = document.querySelector('[role="region"]');
        if (!region) throw new Error("no region on the page");
        return (
          region.getBoundingClientRect().top -
          status.getBoundingClientRect().bottom
        );
      });
    await expect.poll(gap).toBe(0);
    // The wrapper of the status region is the status line; its box and the region's top are read together
    const line = () =>
      page.getByRole("status").evaluate((status) => {
        const wrapper = status.parentElement;
        const region = document.querySelector('[role="region"]');
        if (!wrapper || !region) throw new Error("no status line or region");
        return {
          top: region.getBoundingClientRect().top,
          height: wrapper.getBoundingClientRect().height,
          font: parseFloat(getComputedStyle(wrapper).fontSize),
        };
      });
    const before = await line();
    expect(before.height).toBe(0);
    // The control: the same measure sees the reserved line once a load starts
    await setBusy(page, true);
    await expect.poll(gap).toBeGreaterThan(0);
    // The one move: by the height of the line (its 2.75em minimum), and no more
    const first = await line();
    expect(first.height).toBeCloseTo(2.75 * first.font, 1);
    expect(first.top - before.top).toBeGreaterThan(0);
    expect(first.top - before.top).toBeCloseTo(first.height - before.height, 1);
    // Not again: the indicator, the text, the end of the load and a second load leave the region where it is
    await page.clock.runFor(6000);
    await expect(indicator(page)).toHaveCount(1);
    await expect(page.getByRole("status")).toContainText("Still loading");
    await expect(readOnce(() => line())).resolves.toHaveProperty(
      "top",
      first.top,
    );
    await setBusy(page, false);
    await expect(indicator(page)).toHaveCount(0);
    await afterFrames(page);
    await expect(readOnce(() => line())).resolves.toHaveProperty(
      "top",
      first.top,
    );
    await setBusy(page, true);
    await afterFrames(page);
    await expect(readOnce(() => line())).resolves.toHaveProperty(
      "top",
      first.top,
    );
  });
});

// @spec("A11Y-32")
test.describe("A11Y-32", () => {
  test("shows the still-loading text once: status 'loading' at 6000 ms", async ({
    page,
  }) => {
    await open(page);
    await page.clock.runFor(6000);
    await expect(page.locator("body")).toContainText("Still loading");
    await expect
      .poll(() => visibleCopies(page, "Still loading"))
      .toHaveLength(1);
  });

  test("shows the still-loading text once: status 'ready' with two rows, busy true at 6000 ms", async ({
    page,
  }) => {
    await open(page, "/slow.html?status=ready");
    await set(page, { rows: rows25.slice(0, 2), busy: true });
    await expect(table(page)).toHaveAttribute("aria-busy", "true");
    await page.clock.runFor(6000);
    await expect(page.locator("body")).toContainText("Still loading");
    await expect
      .poll(() => visibleCopies(page, "Still loading"))
      .toHaveLength(1);
  });

  test("shows the stopped message once, in the table: status 'stopped'", async ({
    page,
  }) => {
    await open(page);
    await set(page, { status: "stopped" });
    await drawn(page, "stopped");
    await expect(page.locator("body")).toContainText("Loading stopped");
    await expect
      .poll(() => visibleCopies(page, "Loading stopped"))
      .toEqual([true]);
  });
});

// Sets every animation of the indicator, found the first time and kept after, to `ms`, and reads at once (one task, so
// the page's time cannot move between): whether each is running and in its active phase, the indicator's `transform`,
// and how many of the indicator's animations run when asked afresh. Every call also checks that each kept animation
// still belongs to the indicator now on the page, so a swapped-out bar cannot pass. Playwright's clock does not fake the
// document timeline, so the animations are moved by `currentTime`, not by runFor
const seek = async (page: Page, ms: number) => {
  const read = await page.evaluate((time) => {
    const mine = window as unknown as { __animations?: Animation[] };
    const bar = () => document.querySelector("[data-sdt-progress]");
    mine.__animations ??= bar()?.getAnimations({ subtree: true }) ?? [];
    for (const animation of mine.__animations) animation.currentTime = time;
    return {
      stored: mine.__animations.length,
      attached: mine.__animations.every(
        (a) => (a.effect as KeyframeEffect | null)?.target === bar(),
      ),
      running: mine.__animations.map((a) => a.playState === "running"),
      active: mine.__animations.map(
        (a) => a.effect?.getComputedTiming().progress != null,
      ),
      transform: bar() ? getComputedStyle(bar() as Element).transform : "",
      fresh: (bar()?.getAnimations({ subtree: true }) ?? []).filter(
        (a) => a.playState === "running",
      ).length,
    };
  }, ms);
  expect(read.attached).toBe(true);
  return read;
};
const reduced = (page: Page) =>
  page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);

// @spec("STATE-13")
test.describe("STATE-13", () => {
  test.use({ reducedMotion: "no-preference" });
  test("moves the indicator for 5 seconds after it appears and not after: status 'loading'", async ({
    page,
  }) => {
    await open(page);
    await expect.poll(() => reduced(page)).toBe(false);
    await page.clock.runFor(1000);
    await expect(indicator(page)).toHaveCount(1);
    const start = await seek(page, 0);
    expect(start.stored).toBeGreaterThan(0);
    expect(start.running.every(Boolean)).toBe(true);
    expect(start.active.every(Boolean)).toBe(true);
    await expect
      .poll(async () => (await seek(page, 500)).transform)
      .not.toBe(start.transform);
    await page.clock.runFor(4999);
    const last = await seek(page, 4999);
    expect(last.running.every(Boolean)).toBe(true);
    expect(last.active.every(Boolean)).toBe(true);
    await page.clock.runFor(1);
    await expect(page.getByRole("status")).toContainText("Still loading");
    await expect(indicator(page)).toHaveCount(1);
    const end = await seek(page, 5000);
    expect(end.running.some(Boolean)).toBe(false);
    expect(end.fresh).toBe(0);
  });
});

// @spec("STATE-14")
test.describe("STATE-14", () => {
  test.use({ reducedMotion: "reduce" });
  test("keeps the indicator still at 1000 ms and at 6000 ms: status 'loading'", async ({
    page,
  }) => {
    await open(page);
    await expect.poll(() => reduced(page)).toBe(true);
    await page.clock.runFor(1000);
    await expect(indicator(page)).toHaveCount(1);
    // Still, not missing: the bar has a box, between "Export" and the region
    const place = await page.evaluate(() => {
      const box = (el: Element | null) => {
        if (!el) throw new Error("an element of the page is missing");
        return el.getBoundingClientRect();
      };
      const element = document.querySelector<HTMLElement>(
        "[data-sdt-progress]",
      );
      const bar = box(element);
      const buttons = Array.from(document.querySelectorAll("button"));
      const exported = buttons.find((b) => b.textContent.trim() === "Export");
      return {
        // The layout size, which a transform does not change
        width: element?.offsetWidth ?? 0,
        height: element?.offsetHeight ?? 0,
        top: bar.top,
        bottom: bar.bottom,
        exportBottom: box(exported ?? null).bottom,
        regionTop: box(document.querySelector('[role="region"]')).top,
      };
    });
    expect(place.width).toBeGreaterThan(1);
    expect(place.height).toBeGreaterThan(1);
    expect(place.top).toBeGreaterThanOrEqual(place.exportBottom);
    expect(place.bottom).toBeLessThanOrEqual(place.regionTop);
    await expect.poll(async () => (await seek(page, 0)).fresh).toBe(0);
    await page.clock.runFor(5000);
    await expect(page.getByRole("status")).toContainText("Still loading");
    await expect(indicator(page)).toHaveCount(1);
    await expect.poll(async () => (await seek(page, 5999)).fresh).toBe(0);
  });
});
