// A11Y-11 (spec/table.md, PRD-A8) under a real Windows contrast theme, in Firefox, Chrome and Edge (the Windows
// workflow's contrast job, decision 012): the rows the site's pages serve today. The job's theme step turns the theme
// on and writes its Window and WindowText colours to theme-colors.json. Every test first checks that the theme is on;
// every check is shown both ways in every run: the real element passes it, and a planted break on the same element
// (its mark drawn only by `box-shadow`, which forced colours remove) fails it, so noise that makes two shots of one
// state differ turns the row red too. Elements are styled through the CSSOM only (the site's policy allows no inline
// <style>). Not linted: the root's ESLint ignores windows/ (as nvda-tasks.ts); `tsc -p windows` reads it in CI.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  expect,
  test,
  type ElementHandle,
  type Locator,
  type Page,
} from "@playwright/test";

type Clip = { x: number; y: number; width: number; height: number };
type TableWindow = Window & { __table: { set(props: object): void } };

const START = new Date("2026-01-01T00:00:00Z");

// The theme is on: the media query matches, and an author colour pair computes to the theme's colours
async function guard(page: Page): Promise<void> {
  expect(
    await page.evaluate(() => matchMedia("(forced-colors: active)").matches),
    "the contrast theme is not on: (forced-colors: active) does not match",
  ).toBe(true);
  const theme = JSON.parse(
    readFileSync(join(import.meta.dirname, "theme-colors.json"), "utf8"),
  ) as { window: string; windowText: string };
  const probe = await page.evaluate(() => {
    const p = document.createElement("p");
    p.textContent = "probe";
    p.style.color = "rgb(0, 128, 0)";
    p.style.backgroundColor = "rgb(255, 0, 0)";
    document.body.append(p);
    const style = getComputedStyle(p);
    const colours = { color: style.color, background: style.backgroundColor };
    p.remove();
    return colours;
  });
  expect(probe, "an author colour is not replaced by the theme's").toEqual({
    color: theme.windowText,
    background: theme.window,
  });
}

// `loading` runs a paused clock that many ms after the load (slow.html: "Cancel" shows from 6 s)
async function open(page: Page, address: string, loading = 0): Promise<void> {
  if (loading) {
    await page.clock.install({ time: START });
    await page.clock.pauseAt(new Date(START.getTime() + 1000));
  }
  await page.goto(address);
  if (loading) await page.clock.runFor(loading);
  await guard(page);
  await page.mouse.move(0, 0);
}

const shot = (page: Page, clip: Clip) =>
  page.screenshot({ clip, animations: "disabled", caret: "hide" });

// Two shots must look alike (`alike`) or differ; when they do not, both go into the report, since a Windows run is the
// only place they can be seen. Soft: one run reports every row that fails, not only the first
async function expectShots(
  alike: boolean,
  [a, b]: [string, Buffer][],
  message: string,
): Promise<void> {
  const same = a[1].equals(b[1]);
  if (same !== alike)
    for (const [name, body] of [a, b])
      await test
        .info()
        .attach(`${message}: ${name}`, { body, contentType: "image/png" });
  expect.soft(same, message).toBe(alike);
}

// The element's box, grown by `grow` CSS px on each side and kept inside the viewport's client area: the window's
// scroll bars are the engine's, not the component's, and Chrome and Edge redrew a pixel of one between two shots
// (MEASURED, Export on /table.html?cols=30 in the run of #506)
async function clipOf(
  page: Page,
  element: Locator | ElementHandle,
  grow = 0,
): Promise<Clip> {
  const box = await element.boundingBox();
  if (!box || !box.width || !box.height)
    throw new Error("could not check: the element has no box");
  const size = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  }));
  const x = Math.max(0, box.x - grow);
  const y = Math.max(0, box.y - grow);
  return {
    x,
    y,
    width: Math.min(size.width, box.x + box.width + grow) - x,
    height: Math.min(size.height, box.y + box.height + grow) - y,
  };
}

// Inline style through the CSSOM; null removes the property
const style = (element: ElementHandle, props: Record<string, string | null>) =>
  element.evaluate((el, next) => {
    for (const [name, value] of Object.entries(next))
      if (value === null) (el as HTMLElement).style.removeProperty(name);
      else (el as HTMLElement).style.setProperty(name, value, "important");
  }, props);

// The window's and every region's scroll positions, which a shot pair must share
const scrolls = (page: Page) =>
  page.evaluate(() => [
    window.scrollX,
    window.scrollY,
    ...[...document.querySelectorAll('[role="region"]')].flatMap((r) => [
      r.scrollLeft,
      r.scrollTop,
    ]),
  ]);

// "drawn": the element's box differs from the same box with the element hidden. A handle, not a locator: a hidden
// element leaves the accessibility tree a role locator reads.
async function drawn(
  page: Page,
  element: ElementHandle,
): Promise<[string, Buffer][]> {
  const clip = await clipOf(page, element);
  const shown = await shot(page, clip);
  await style(element, { visibility: "hidden" });
  const hidden = await shot(page, clip);
  await style(element, { visibility: null });
  return [
    ["shown", shown],
    ["hidden", hidden],
  ];
}

// The planted break of a drawn row: no text, border, background or outline, and a mark drawn by box-shadow only. The
// background colour goes too: the theme keeps a button's, and Try again's rounded corners, since #452, came out one
// step off the page's colour (MEASURED in the shots of Windows run 47569150313; that the colour is the cause, INFERRED,
// and the plant fails since)
const SHADOW_ONLY = {
  appearance: "none",
  display: "inline-block",
  "font-size": "0",
  "border-style": "none",
  "background-color": "transparent",
  "background-image": "none",
  "outline-style": "none",
  "min-block-size": "8px",
  "min-inline-size": "8px",
  "box-shadow": "inset 0 0 0 4px rgb(255, 0, 0)",
};

const NO_SHADOW_ONLY = Object.fromEntries(
  Object.keys(SHADOW_ONLY).map((k) => [k, null]),
);

// A finite animation (the progress indicator grows from its centre in 5 s of real time) is run to its end first, so
// the box measured is the box shot. `unclassed`: the element's mark is a pseudo-element, which the CSSOM cannot style,
// so the planted break also takes the element's class away (a separator's line is its ::before's border); the box
// the class gave it is kept inline, so the break is shot in the same box as the element
async function expectDrawn(
  found: Locator,
  name: string,
  unclassed = false,
): Promise<void> {
  await expect(found, `could not check: ${name} is not shown`).toBeVisible();
  const page = found.page();
  const element = await found.elementHandle();
  if (!element) throw new Error(`could not check: no ${name}`);
  await element.evaluate((el) => {
    for (const animation of el.getAnimations()) animation.finish();
  });
  await expectShots(false, await drawn(page, element), `${name} is not drawn`);
  const classes = await element.evaluate(
    (el) => el.getAttribute("class") ?? "",
  );
  const clip = unclassed ? await clipOf(page, element) : null;
  const kept = unclassed
    ? await element.evaluate((el) => {
        const computed = getComputedStyle(el);
        const box = Object.fromEntries(
          ["float", "width", "height", "margin-left", "margin-right"].map(
            (name) => [name, computed.getPropertyValue(name)],
          ),
        );
        el.removeAttribute("class");
        return box;
      })
    : {};
  await style(element, { ...SHADOW_ONLY, ...kept });
  if (clip)
    expect(
      await clipOf(page, element),
      `could not check: ${name}'s planted break moved its box`,
    ).toEqual(clip);
  await expectShots(
    true,
    await drawn(page, element),
    `${name}: the planted break (a mark drawn by box-shadow only) is still drawn, so the check cannot fail`,
  );
  await style(element, {
    ...NO_SHADOW_ONLY,
    ...Object.fromEntries(Object.keys(kept).map((k) => [k, null])),
  });
  if (unclassed)
    await element.evaluate(
      (el, value) => el.setAttribute("class", value),
      classes,
    );
}

// The planted break of a box row: the box drawn by nothing but a box-shadow, one shadow per state, so its states differ
// only where the shadow is painted
const STATE_SHADOWS = [
  "inset 0 0 0 1px rgb(255, 0, 0)",
  "inset 0 0 0 4px rgb(255, 0, 0)",
  "inset 0 -4px 0 0 rgb(255, 0, 0)",
];

// A box's states differ pairwise. `states` puts the box in each state, in order; the box is unfocused for each shot, and
// every shot is of the box's box as found, once two reads a frame apart agree (an opened dialog may still be placed),
// which every state must keep
async function expectStatesDiffer(
  found: Locator,
  name: string,
  states: [string, () => Promise<void>][],
): Promise<void> {
  if (states.length > STATE_SHADOWS.length)
    throw new Error(`could not check: ${name} has more states than shadows`);
  await expect(found, `could not check: ${name} is not shown`).toBeVisible();
  const page = found.page();
  const element = await found.elementHandle();
  if (!element) throw new Error(`could not check: no ${name}`);
  let clip = await clipOf(page, element);
  await expect
    .poll(async () => {
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(resolve)),
      );
      const last = clip;
      clip = await clipOf(page, element);
      return JSON.stringify(clip) === JSON.stringify(last);
    }, `could not check: ${name} does not keep still`)
    .toBe(true);
  const shots = async (broken: boolean) => {
    const taken: [string, Buffer][] = [];
    for (const [i, [state, enter]] of states.entries()) {
      await enter();
      await element.evaluate((el) => (el as HTMLElement).blur());
      expect(
        await clipOf(page, element),
        `could not check: ${name} moved when ${state}`,
      ).toEqual(clip);
      if (broken)
        await style(element, {
          ...SHADOW_ONLY,
          "box-shadow": STATE_SHADOWS[i],
        });
      taken.push([state, await shot(page, clip)]);
      if (broken) await style(element, NO_SHADOW_ONLY);
    }
    return taken;
  };
  const real = await shots(false);
  const broken = await shots(true);
  for (let i = 0; i < states.length; i++)
    for (let j = i + 1; j < states.length; j++) {
      await expectShots(
        false,
        [real[i], real[j]],
        `${name}: ${real[i][0]} and ${real[j][0]} look the same`,
      );
      await expectShots(
        true,
        [broken[i], broken[j]],
        `${name}: the planted break (${broken[i][0]} and ${broken[j][0]} told apart by box-shadow only) still differs, so the check cannot fail`,
      );
    }
}

// The focused element, as a list entry: its role or tag and its name
const describe = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const label =
      el.getAttribute("aria-label") ??
      (el instanceof HTMLInputElement || el instanceof HTMLSelectElement
        ? // a label around the control also holds the control's own text (a select's options)
          (el.labels?.[0]?.textContent?.replace(el.textContent ?? "", "") ??
          el.type)
        : el.textContent);
    const text = (label ?? "").trim().replace(/\s+/g, " ");
    return `${el.getAttribute("role") ?? el.tagName.toLowerCase()} ${text}`;
  });

// One focus row on the element that holds the keyboard focus: focused and unfocused differ, and with its indicator
// replaced by a box-shadow ring (the planted break) they do not. The break takes the border with the outline: Chrome
// and Edge paint a focused field's border in the theme's Highlight colour (MEASURED, the fields and the select after
// #452). The focused shots come first; the scroll positions must not move between the shots. Focus is given back for
// the next Tab.
async function expectFocusShown(page: Page, name: string): Promise<void> {
  const element = await page.locator(":focus").elementHandle();
  if (!element) throw new Error(`could not check: ${name} lost the focus`);
  expect(
    await element.evaluate((el) => el.matches(":focus-visible")),
    `could not check: ${name} does not match :focus-visible`,
  ).toBe(true);
  const clip = await clipOf(page, element, 8);
  // Forced colours override caret-color, so Playwright's caret hiding fails in a text field and the caret alone would
  // make focused and unfocused differ (MEASURED in Chromium's emulation): the field's text start is moved out of its
  // box for all four shots, which leaves its border and any ring where they are
  const typed = await element.evaluate((el) => el.matches("input, textarea"));
  if (typed) await style(element, { "text-indent": "-10000px" });
  const before = await scrolls(page);
  const focused = await shot(page, clip);
  await style(element, {
    "outline-style": "none",
    "border-style": "none",
    "box-shadow": "0 0 0 3px rgb(255, 0, 0)",
  });
  const brokenFocused = await shot(page, clip);
  await element.evaluate((el) => (el as HTMLElement).blur());
  await style(element, { "box-shadow": null });
  const brokenUnfocused = await shot(page, clip);
  await style(element, { "outline-style": null, "border-style": null });
  const unfocused = await shot(page, clip);
  if (typed) await style(element, { "text-indent": null });
  expect(await scrolls(page), `${name}: a shot scrolled the page`).toEqual(
    before,
  );
  await expectShots(
    false,
    [
      ["focused", focused],
      ["unfocused", unfocused],
    ],
    `${name}: focused and unfocused look the same`,
  );
  await expectShots(
    true,
    [
      ["focused with the break", brokenFocused],
      ["unfocused with the break", brokenUnfocused],
    ],
    `${name}: the planted break (a focus ring drawn by box-shadow only) still differs, so the check cannot fail`,
  );
  await element.evaluate((el) =>
    (el as HTMLElement).focus({ preventScroll: true }),
  );
}

// Tabs from the start of the page through every stop until focus leaves the page or comes back to the first, checking
// each. On a filter button it presses Enter, so its dialog's controls are reached in turn (A11Y-45): opening moves
// focus to the dialog's first field (FILT-12) in the dialog's toggle event, which comes before the next Tab in one
// engine and after it in another, so the loop waits for it and takes that field as the next stop. Returns the stops.
async function tabThrough(page: Page): Promise<string[]> {
  const seen: string[] = [];
  let opened = false;
  for (let i = 0; i < 80; i++) {
    if (!opened) await page.keyboard.press("Tab");
    const name = await describe(page);
    if (name === null || name === seen[0]) return seen;
    seen.push(name);
    await expectFocusShown(page, name);
    opened = await page
      .locator(":focus")
      .evaluate((el) => el.hasAttribute("popovertarget"));
    if (opened) {
      await page.keyboard.press("Enter");
      await expect
        .poll(
          () =>
            page.evaluate(
              () => !!document.activeElement?.closest(":popover-open"),
            ),
          `could not check: opening the dialog of ${name} did not move focus into it`,
        )
        .toBe(true);
    }
  }
  throw new Error(
    `could not check: more than 80 Tab stops: ${seen.join(", ")}`,
  );
}

// "a <name>" for the rows' links 01 to `count`
const links = (name: (n: string) => string, count: number) =>
  Array.from(
    { length: count },
    (_, i) => `a ${name(String(i + 1).padStart(2, "0"))}`,
  );

// The pages, their Tab stops in order. A new control on one of them is a new row here.
// `ready` names the button the page must show before the first Tab.
const PAGES: {
  address: string;
  width?: number;
  loading?: number;
  ready?: string;
  stops: string[];
}[] = [
  {
    address: "/sort.html",
    stops: [
      ...["Code", "Name", "Region"].map((name) => `button ${name}`),
      ...links((n) => `Open C${n}`, 25),
    ],
  },
  {
    address: "/pager.html",
    stops: [
      "First page",
      "Previous page",
      ...[1, 2, 3, 4, 5, 10].map((n) => `Page ${n}`),
      "Next page",
      "Last page",
    ].map((name) => `button ${name}`),
  },
  {
    address: "/filters.html",
    stops: [
      "button Name",
      "button Region",
      "button Filter Region",
      "input Filter Region text",
      "button Filter Link",
      "input Filter Link text",
      ...links((n) => `Open Item ${Number(n)}`, 5),
    ],
  },
  {
    address: "/filter-dialog.html?search",
    stops: [
      "input Search",
      "button Filter Name",
      "input Filter Name text",
      "button Filter Status",
      "input Active",
      "input Inactive",
      "button Filter Kind",
      "input Find Kind options",
      ..."Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Inactive"
        .split(" ")
        .map((name) => `input ${name}`),
      "button Code",
    ],
  },
  {
    address: "/slow.html",
    loading: 6000,
    ready: "Cancel",
    stops: ["a All orders", "button Export", "button Cancel"],
  },
  {
    address: "/slow.html?status=stopped",
    ready: "Try again",
    stops: ["a All orders", "button Export", "button Try again"],
  },
  {
    address: "/local.html",
    stops: [
      // PageSize, first on the line above the table (LPAGE-08)
      "select rows per page",
      "input Search",
      "button Reset table",
      "button Columns",
      ...["Name", "Region", "Amount"].flatMap((n) => [
        `input ${n}`,
        `button Move earlier ${n}`,
        `button Move later ${n}`,
      ]),
      "button Name",
      "button Filter Name",
      "input Filter Name text",
      "button Region",
      "button Filter Region",
      ...["North", "South", "East", "West", "(empty)"].map((n) => `input ${n}`),
      "button Amount",
      "button First page",
      "button Previous page",
      ...[1, 2, 3].map((n) => `button Page ${n}`),
      "button Next page",
      "button Last page",
    ],
  },
  {
    address: "/table.html?cols=30",
    width: 600,
    stops: ["button Export", "region Orders table", "a After the table"],
  },
];

test.describe("A11Y-11 under the contrast theme", () => {
  test("the screenshots paint the theme: two author backgrounds look the same, and differ with forced-color-adjust none", async ({
    page,
  }) => {
    await open(page, "/sort.html");
    // Red and blue, then red and blue kept from forced colours, each 40 px square at the viewport's top left
    const boxes = [
      [0, 0, "rgb(255, 0, 0)", ""],
      [50, 0, "rgb(0, 0, 255)", ""],
      [0, 50, "rgb(255, 0, 0)", "none"],
      [50, 50, "rgb(0, 0, 255)", "none"],
    ] as const;
    const shots = [];
    for (const [x, y, colour, adjust] of boxes) {
      await page.evaluate(
        ({ x, y, colour, adjust }) => {
          const box = document.createElement("div");
          box.style.cssText = `position: fixed; left: ${x}px; top: ${y}px; width: 40px; height: 40px;
            z-index: 2147483647; background-color: ${colour}; forced-color-adjust: ${adjust || "auto"}`;
          document.body.append(box);
        },
        { x, y, colour, adjust },
      );
      shots.push(await shot(page, { x, y, width: 40, height: 40 }));
    }
    const [red, blue, redKept, blueKept] = shots as Buffer[];
    await expectShots(
      false,
      [
        ["red kept", redKept],
        ["blue kept", blueKept],
      ],
      "could not check: two different author backgrounds with forced-color-adjust none look the same",
    );
    await expectShots(
      true,
      [
        ["red", red],
        ["blue", blue],
      ],
      "the screenshot shows author backgrounds, not the theme's",
    );
  });

  for (const { address, width, loading, ready, stops } of PAGES)
    test(`every Tab stop of ${address} shows its focus`, async ({ page }) => {
      if (width) await page.setViewportSize({ width, height: 720 });
      await open(page, address, loading);
      if (ready)
        await expect(
          page.getByRole("button", { name: ready, exact: true }),
        ).toBeVisible();
      expect(await tabThrough(page)).toEqual(stops);
    });

  // The one-column mark (both triangles, the other one muted, which forced colours hide) and the rank-2 mark (the
  // direction's triangle and the rank), each found as SORT-13 states: the header cell's one hidden element
  for (const { title, lead } of [
    { title: "the one-column sort mark", lead: [] },
    { title: "the rank-2 sort mark", lead: [{ id: "code", direction: "asc" }] },
  ])
    test(`${title}: ascending and descending differ`, async ({ page }) => {
      await open(page, "/sort.html");
      const set = (direction: string) =>
        page.evaluate(
          (sort) => (window as unknown as TableWindow).__table.set({ sort }),
          [...lead, { id: "name", direction }],
        );
      const header = page.getByRole("columnheader", { name: "Name" });
      const mark = header.locator('[aria-hidden="true"]');
      await set("asc");
      await expect(mark).toHaveAttribute("data-sdt-direction", "asc");
      await expect(
        mark,
        "could not check: Name's mark is not the expected one",
      ).toHaveText(lead.length ? "2" : "");
      const clip = await clipOf(page, header);
      const asc = await shot(page, clip);
      await set("desc");
      await expect(mark).toHaveAttribute("data-sdt-direction", "desc");
      const desc = await shot(page, clip);
      await expectShots(
        false,
        [
          ["ascending", asc],
          ["descending", desc],
        ],
        "ascending and descending look the same",
      );
      // The planted break: the mark's own drawing taken away (its class, so the stylesheet draws no triangle, and its
      // text) and the direction drawn by a box-shadow above or below the empty mark
      const handle = await mark.elementHandle();
      if (!handle) throw new Error("could not check: no sort mark");
      const marked = async (direction: string, offset: string) => {
        await set(direction);
        await expect(mark).toHaveAttribute("data-sdt-direction", direction);
        await handle.evaluate((el) => el.removeAttribute("class"));
        await style(handle, {
          "font-size": "0",
          display: "inline-block",
          "inline-size": "8px",
          "block-size": "8px",
          "box-shadow": `0 ${offset} 0 0 rgb(255, 0, 0)`,
        });
        return shot(page, clip);
      };
      const brokenAsc = await marked("asc", "-3px");
      const brokenDesc = await marked("desc", "3px");
      await expectShots(
        true,
        [
          ["ascending with the break", brokenAsc],
          ["descending with the break", brokenDesc],
        ],
        "the planted break (a direction drawn by box-shadow only) still differs, so the check cannot fail",
      );
    });

  test("loading: the progress indicator, Still loading and Cancel are drawn", async ({
    page,
  }) => {
    await open(page, "/slow.html", 6000);
    await expectDrawn(
      page.locator("[data-sdt-progress]"),
      "the progress indicator",
    );
    await expectDrawn(
      page.getByText("Still loading", { exact: true }),
      "Still loading",
    );
    await expectDrawn(
      page.getByRole("button", { name: "Cancel", exact: true }),
      "Cancel",
    );
  });

  test("stopped: Try again is drawn", async ({ page }) => {
    await open(page, "/slow.html?status=stopped");
    await expectDrawn(
      page.getByRole("button", { name: "Try again", exact: true }),
      "Try again",
    );
  });

  // select.html: rows r1 "Beta" and r2 "alpha", the selection set as the application's state
  test("the row boxes: unchecked, checked and, for the header box, mixed differ pairwise", async ({
    page,
  }) => {
    await open(page, "/select.html");
    const select = (selected: string[]) =>
      page.evaluate(
        (next) => (window as unknown as TableWindow).__table.set(next),
        { selected },
      );
    const shows = (box: Locator, checked: boolean, mixed = false) =>
      expect
        .poll(() =>
          box.evaluate((el: HTMLInputElement) => [
            el.checked,
            el.indeterminate,
          ]),
        )
        .toEqual([checked, mixed]);
    const pageBox = page.getByRole("checkbox", {
      name: "Select all rows on this page",
      exact: true,
    });
    await expectStatesDiffer(pageBox, "the header box", [
      [
        "unchecked",
        async () => (await select([]), await shows(pageBox, false)),
      ],
      [
        "checked",
        async () => (await select(["r1", "r2"]), await shows(pageBox, true)),
      ],
      [
        "mixed",
        async () => (await select(["r1"]), await shows(pageBox, false, true)),
      ],
    ]);
    const rowBox = page.getByRole("checkbox", {
      name: "Select row Beta",
      exact: true,
    });
    await expectStatesDiffer(rowBox, "the row box", [
      ["unchecked", async () => (await select([]), await shows(rowBox, false))],
      [
        "checked",
        async () => (await select(["r1"]), await shows(rowBox, true)),
      ],
    ]);
  });

  // local.html: the chooser opened and each box pressed by keys, so the mouse stays outside the component; blur leaves
  // the chooser open (it closes when focus moves elsewhere, not when it leaves the page's elements)
  test("the column chooser's boxes: unchecked and checked differ", async ({
    page,
  }) => {
    await open(page, "/local.html");
    await page
      .getByRole("button", { name: "Columns", exact: true })
      .press("Enter");
    const chooser = page.getByRole("dialog", { name: "Columns", exact: true });
    for (const label of ["Name", "Region", "Amount"]) {
      const box = chooser.getByRole("checkbox", { name: label, exact: true });
      const to = (checked: boolean) => async () => {
        if ((await box.isChecked()) !== checked) await box.press("Space");
        await expect(box).toBeChecked({ checked });
      };
      await expectStatesDiffer(box, `the chooser's ${label} box`, [
        ["checked", to(true)],
        ["unchecked", to(false)],
      ]);
      // Shown again, so the next box's column is the only one hidden
      await to(true)();
    }
  });

  // columns.html?widths: the columns resizable once the application's state has widths
  test("the column separators are drawn", async ({ page }) => {
    await open(page, "/columns.html?widths");
    await page.evaluate(
      (next) => (window as unknown as TableWindow).__table.set(next),
      {
        columnState: {
          hidden: [],
          widths: { name: 200, code: 120, date: 120 },
        },
      },
    );
    for (const label of ["Name", "Code", "Date"])
      await expectDrawn(
        page.getByRole("separator", { name: `${label} width`, exact: true }),
        `${label}'s separator`,
        true,
      );
  });
});
