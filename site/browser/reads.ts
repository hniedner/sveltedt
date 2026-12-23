// What the real-browser specs share: the key that moves focus on, A11Y-16's read, the axe run, the focus ring's read,
// the check that no token is defined, the wait for two frames, a paste, the dialog edge check, a press on a box's
// label, a dialog opened by its trigger and an application's Escape listener around the table.
import { writeFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";

// The test page of the table (site/table.html and table-plain.html) lets a test change its props
export type TableWindow = Window & { __table: { set(props: object): void } };
// The filter dialog's page (site/filter-dialog.html) also records each callback's argument and the Escapes it saw
export type DialogWindow = TableWindow & {
  __calls: { onfilters: unknown[]; onsort: unknown[]; escapes: number };
};

// The key that moves focus to the next stop. WebKit on macOS skips buttons on Tab under the system's default keyboard
// setting, and its keyboard users press Option+Tab (microsoft/playwright issue 41808); every other engine and platform
// tabs to buttons, and Alt+Tab would not move focus in Firefox.
export const tabKey = (browserName: string): string =>
  browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";

// The key that moves focus to the previous stop, for the same reason
export const shiftTabKey = (browserName: string): string =>
  browserName === "webkit" && process.platform === "darwin"
    ? "Alt+Shift+Tab"
    : "Shift+Tab";

// A11Y-16's visible: rendered and not hidden by display, visibility, opacity or hidden, at any scroll position. The
// text is what a reader gets; the elements are named by their place in the tree.
export const visibleNow = (page: Page) =>
  page.evaluate(() => {
    const place = (el: Element): string => {
      const parent = el.parentElement;
      return parent === null
        ? el.tagName
        : `${place(parent)}>${el.tagName}${[...parent.children].indexOf(el)}`;
    };
    const shown = [...document.body.querySelectorAll("*")].filter((el) =>
      el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
    );
    return { text: document.body.innerText, elements: shown.map(place) };
  });

// The axe runs of each test so far, which number its incomplete files
const axeRuns = new WeakMap<TestInfo, number>();
// Runs axe on the page. Pass: no serious or critical violation, and a rule passed on a node inside the component, an
// element matching `within` (a mustPass rule too, when named). Finding: the violations, printed with their rule ids,
// checked first, so a rule that fails on every node inside reads as its violation. Could not check: no such pass.
// Incomplete items never count as a pass: they go to the test's output folder as axe-incomplete-<n>.json, which CI
// uploads, for the release's manual review (docs/engineering/releasing.md, the release pull request's description). The guard is weak by design: the node inside `within` may be a
// heading or the status node, not the table itself; a test that needs a rule to have passed on a given control reads
// `results.passes` itself
export async function axeClean(
  page: Page,
  testInfo: TestInfo,
  mustPass?: string,
  within = ".sdt",
) {
  const results = await new AxeBuilder({ page }).analyze();
  const run = (axeRuns.get(testInfo) ?? 0) + 1;
  axeRuns.set(testInfo, run);
  if (results.incomplete.length > 0)
    await writeFile(
      testInfo.outputPath(`axe-incomplete-${run}.json`),
      JSON.stringify(results.incomplete, null, 2),
    );
  // The passes of the rules asked for (all rules when none is named) that touch a node inside `within`
  const passedInside = (id?: string) =>
    page.evaluate(
      ([targets, scope]) =>
        targets.some((t) => document.querySelector(t)?.closest(scope)),
      [
        results.passes
          .filter((rule) => id === undefined || rule.id === id)
          .flatMap((rule) => rule.nodes.map((node) => String(node.target[0]))),
        within,
      ] as const,
    );
  expect(
    results.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => `${v.id} (${v.impact})`),
  ).toEqual([]);
  await expect
    .poll(
      () => passedInside(),
      `could not check: axe passed nothing inside ${within}`,
    )
    .toBe(true);
  if (mustPass !== undefined)
    await expect
      .poll(
        () => passedInside(mustPass),
        `could not check: ${mustPass} passed nothing inside ${within}`,
      )
      .toBe(true);
  return results;
}

// axeClean's bar and no violation of any impact: for the statements that say "no axe violation" and not "no serious or
// critical" (the gallery's, NEW-03's)
export async function axeNone(
  page: Page,
  testInfo: TestInfo,
  mustPass?: string,
  within = ".sdt",
): Promise<void> {
  const results = await axeClean(page, testInfo, mustPass, within);
  expect(results.violations.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
}

// An element's outline (the region's, a sort button's) as the browser computes it. The statement also accepts a box
// shadow; no engine's own ring is one, so a rule that moves the indicator to a shadow extends this read
export const ring = (target: Locator) =>
  target.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth),
      color: style.outlineColor,
    };
  });

// The alpha of a computed colour: rgb() and rgba() (comma or space separated), and color(<space> ...) with or without
// "/ alpha". A form it cannot read is a test to fix, never a pass
export function alphaOf(color: string): number {
  const slash = /^(?:rgb|rgba|color)\([^/)]*\/\s*([\d.]+)(%?)\s*\)$/.exec(
    color,
  );
  if (slash) return Number(slash[1]) / (slash[2] ? 100 : 1);
  if (/^(?:rgb|color)\([^/,)]*\)$/.test(color)) return 1;
  const comma =
    /^rgba?\(\s*[\d.]+,\s*[\d.]+,\s*[\d.]+(?:,\s*([\d.]+))?\s*\)$/.exec(color);
  if (comma) return comma[1] === undefined ? 1 : Number(comma[1]);
  throw new Error(`could not check: no alpha read from the colour ${color}`);
}

// A11Y-07's and THEME-06's read of the keyboard-focused region, and SORT-19's and SORT-22's of a sort button: it
// matches :focus-visible, and its ring is drawn, wide enough, not transparent and not the unfocused one
export async function expectRing(
  target: Locator,
  unfocused: Awaited<ReturnType<typeof ring>>,
): Promise<void> {
  await expect
    .poll(
      () => target.evaluate((element) => element.matches(":focus-visible")),
      "could not check: the focused element does not match :focus-visible",
    )
    .toBe(true);
  // The ring is drawn once the focus style applies: its four reads retry together
  await expect(async () => {
    const focused = await ring(target);
    expect(focused.style).not.toBe("none");
    expect(focused.width).toBeGreaterThanOrEqual(1);
    expect(alphaOf(focused.color)).toBeGreaterThan(0);
    expect(focused).not.toEqual(unfocused);
  }).toPass({ timeout: 5_000 });
}

// No token of the package stylesheet has a value on any element of `scope` or inside it (.sdt unless named): the names
// are read from the loaded sheet; could not check when it gave none
export async function expectNoToken(page: Page, scope = ".sdt"): Promise<void> {
  const tokens = await page.evaluate((within) => {
    const sheet = [...document.styleSheets].find((s) =>
      s.href?.endsWith("/sdt/styles.css"),
    );
    const text = [...(sheet?.cssRules ?? [])].map((r) => r.cssText).join("\n");
    const names = [...new Set(text.match(/--sdt-[\w-]+/g))];
    const set = names.flatMap((name) =>
      [...document.querySelectorAll(`:is(${within}), :is(${within}) *`)]
        .filter((el) => getComputedStyle(el).getPropertyValue(name) !== "")
        .map((el) => `${name} on ${el.tagName}`),
    );
    return { names: names.length, set };
  }, scope);
  expect(tokens.names, "could not check: no token name read").toBeGreaterThan(
    0,
  );
  expect(tokens.set, "a token has a value").toEqual([]);
}

// Whether the device can hover, as the stylesheet's `@media (hover: hover)` asks
export const canHover = (page: Page) =>
  page.evaluate(() => matchMedia("(hover: hover)").matches);

// Two frames later: pending effects, observers and paint have run (a resize observer's callback is one use). Never on a
// page whose clock is paused (openPaused): no frame comes, and the call waits until the test times out
export const settled = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );

// Moves the pointer onto `target`, waits until the browser reports the element hovered, then two frames: a read after it
// sees the state the hover leads to, not the state before the hover took hold
export const hoverSettled = async (page: Page, target: Locator) => {
  await target.hover();
  await expect
    .poll(() => target.evaluate((element) => element.matches(":hover")), {
      message: "could not check: the pointer is not over the element",
    })
    .toBe(true);
  await settled(page);
};

// Puts `value` into the field with one paste from the clipboard, as a user's paste does, and checks the engine kept
// every character. Not `insertText` or `fill`: Firefox drops U+0001 and U+007F from both. Chromium refuses a clipboard
// write without a grant; Firefox and WebKit throw on that grant, so only Chromium gets it. Each engine keeps its own
// clipboard in a headless run (MEASURED on macOS), and so does each browser process, so two workers of one engine do
// not share one (MEASURED 2026-12-11 on macOS: two processes per engine each pasted their own text); a headed run may
// overwrite the developer's own clipboard: run headless to keep it. The per-row check at the end stays because
// Chromium's clipboard carries over between tests in one worker, so a failed write would paste the previous test's text
export async function paste(page: Page, field: Locator, value: string) {
  const context = page.context();
  if (context.browser()?.browserType().name() === "chromium")
    await context.grantPermissions(["clipboard-write"]);
  await page.evaluate((text) => navigator.clipboard.writeText(text), value);
  await field.focus();
  await page.keyboard.press("ControlOrMeta+V");
  await expect(
    field,
    "could not check: the engine dropped a pasted character",
  ).toHaveValue(value);
}

// FILT-34's four-edge check: whether the element at a point 2 px inside each edge of the dialog's box (top, right,
// bottom, left, the middle of the other axis) is the dialog or something in it, so nothing covers or clips the dialog
export const edgesShown = (
  dialog: Locator,
  box: { x: number; y: number; width: number; height: number },
): Promise<boolean[]> => {
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const edges = [
    { x: middle.x, y: box.y + 2 },
    { x: box.x + box.width - 2, y: middle.y },
    { x: middle.x, y: box.y + box.height - 2 },
    { x: box.x + 2, y: middle.y },
  ];
  return dialog.evaluate(
    (element, points) =>
      points.map(({ x, y }) => {
        const hit = document.elementFromPoint(x, y);
        return hit !== null && element.contains(hit);
      }),
    edges,
  );
};

// Counts, in the real browser, how often `words` are put into `target`: a node added with them, or a text changed from
// a value without them to one with them (A11Y-20's "added", as src/lib/slow-load.test.ts counts it in the simulated
// DOM). Install it before the step. `added` takes the records still queued first, so the count is the whole step's;
// a test proves the counter counts on that element with a row that must read at least 1. test/watch-additions.ts is its
// twin for the simulated DOM, which cannot share this one (it runs inside the page): change the two together
export async function watchAdditions(target: Locator, words: string) {
  const key = `__added:${words}`;
  await target.evaluate(
    (region, { name, text }) => {
      const state = { added: 0 };
      const count = (records: MutationRecord[]) => {
        for (const record of records) {
          if (record.type === "childList") {
            for (const node of record.addedNodes)
              if (node.textContent?.includes(text)) state.added += 1;
          } else if (
            record.oldValue !== null &&
            !record.oldValue.includes(text) &&
            record.target.textContent?.includes(text)
          ) {
            state.added += 1;
          }
        }
      };
      const observer = new MutationObserver(count);
      observer.observe(region, {
        childList: true,
        characterData: true,
        characterDataOldValue: true,
        subtree: true,
      });
      Object.assign(window, {
        [name]: () => {
          count(observer.takeRecords());
          return state.added;
        },
      });
    },
    { name: key, text: words },
  );
  return {
    added: (): Promise<number> =>
      target.page().evaluate((name) => {
        const read = (window as unknown as Record<string, () => number>)[name];
        if (read === undefined) throw new Error("could not check: no watcher");
        return read();
      }, key),
  };
}

// A11Y-39's press on a box's target, the label that wraps it: 2 px inside the label's bottom end corner, away from the
// box, with Shift held when asked, once the test has asserted that the label is what the pointer hits there
export async function pressLabel(
  page: Page,
  box: Locator,
  shift = false,
): Promise<void> {
  const label = box.locator("xpath=ancestor::label[1]");
  await expect(label, "the box has no label").toHaveCount(1);
  // The corner is read in the viewport: a row below the fold is scrolled to first
  await label.scrollIntoViewIfNeeded();
  const rect = await label.boundingBox();
  const point = {
    x: (rect?.x ?? 0) + (rect?.width ?? 0) - 2,
    y: (rect?.y ?? 0) + (rect?.height ?? 0) - 2,
  };
  await expect
    .poll(
      () =>
        label.evaluate(
          (element, { x, y }) => document.elementFromPoint(x, y) === element,
          point,
        ),
      "could not check: the corner is not the label's",
    )
    .toBe(true);
  if (shift) await page.keyboard.down("Shift");
  await page.mouse.click(point.x, point.y);
  if (shift) await page.keyboard.up("Shift");
}

// A press on a dialog's trigger (a filter button, "Columns"), and the dialog it opened, once the dialog's own focus is
// on a field in it (FILT-12, COL-26). That focus comes with the dialog's `toggle`, which Chromium sends as late as the
// next frame; a press before then can land outside the still-opening dialog and close it (#954). A shown dialog is not
// enough to wait for. The dialog returned does not depend on focus, which a later press may move: it is the open
// dialog, the one open popover (opening an auto popover closes the others)
export async function openBy(trigger: Locator): Promise<Locator> {
  const page = trigger.page();
  await trigger.click();
  await expect(
    page.locator(":popover-open:has(input:focus)"),
    `could not check: ${String(trigger)} opened no dialog with focus on a field`,
  ).toHaveCount(1);
  return page.getByRole("dialog").and(page.locator(":popover-open"));
}

// The application's own listener on the element that holds the table (the page's `main`), as a modal of its own would
// listen; it counts Escape key events, which `aroundCount` reads (FILT-36, COL-28)
export const listenAround = (page: Page) =>
  page.locator("main").evaluate((element) => {
    element.addEventListener("keydown", (event) => {
      if ((event as KeyboardEvent).key !== "Escape") return;
      const counts = window as unknown as { __around?: number };
      counts.__around = (counts.__around ?? 0) + 1;
    });
  });
export const aroundCount = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __around?: number }).__around ?? 0,
  );
