// THEME-70: the component's own focus ring. Each view of the statement's table walks the
// component's Tab stops with A11Y-45's walk (tab-walk.ts), opens each dialog in turn, and reads the ring of every stop;
// the elements only script can focus (the region, the table, a grip, the skip link's target) are read the same way.
import {
  expect,
  test,
  type ElementHandle,
  type Locator,
  type Page,
} from "@playwright/test";
import { more } from "./columns-page.ts";
import { openPaused } from "./forced.ts";
import { channels, computed, contrast } from "./colours.ts";
import { tabKey } from "./reads.ts";
import { walk, type Each } from "./tab-walk.ts";

// THEME-70's elements, as the stylesheet's rule names them
const OWN =
  ".sdt-button, .sdt-field, .sdt-sort, .sdt-box > input, .sdt-option input, .sdt-separator, .sdt-grip, .sdt-skip, .sdt-skip-end, .sdt-dialog, .sdt-region, .sdt-table";

// THEME-70's elements that are Tab stops: each walk must read every kind its scope shows (the grips, the skip target,
// the dialogs, the region and the table are focused by script, in their own rows)
const TAB_STOPS = [
  ".sdt-button",
  ".sdt-field",
  ".sdt-sort",
  ".sdt-box > input",
  ".sdt-option input",
  ".sdt-separator",
  ".sdt-skip",
];
// The kinds of THEME-70's Tab stops a scope shows before its walk (the skip link is hidden until focused)
const shown = (scope: Locator) =>
  scope.evaluate(
    (root, kinds) =>
      kinds.filter((kind) =>
        [...root.querySelectorAll(kind)].some(
          (element) =>
            element.checkVisibility() || element.matches(".sdt-skip"),
        ),
      ),
    TAB_STOPS,
  );

const DIALOGS = ["Filter Name", "Filter Code", "Columns"] as const;
const CODE_LINE = "Columns, Code's line open";

// The ring a view asks for: its colour (as the page computes it), by name
type Want = { colour: string };

// The ring of the focused element and the backgrounds from it (or its parent, for a ring drawn outside) up to the root
type Read = {
  style: string;
  width: number;
  offset: number;
  colour: string;
  chain: string[];
  component: boolean;
  listed: boolean;
  kinds: string[];
};
const read = (element: ElementHandle, inside: boolean) =>
  element.evaluate(
    (focused: Element, [within, own, stops]): Read => {
      const style = getComputedStyle(focused);
      const chain: string[] = [];
      for (
        let at: Element | null = within ? focused : focused.parentElement;
        at;
        at = at.parentElement
      )
        chain.push(getComputedStyle(at).backgroundColor);
      return {
        style: style.outlineStyle,
        width: parseFloat(style.outlineWidth),
        offset: parseFloat(style.outlineOffset),
        colour: style.outlineColor,
        chain,
        // The component's own stop: one THEME-70 lists, or a control carrying an `sdt-` class itself. An application's
        // control in a snippet (the full page's "Dates" and "Clear selection", FULL-13 and FULL-14) carries neither
        component:
          focused.matches(own) ||
          /(^|\s)sdt-/.test(focused.getAttribute("class") ?? ""),
        listed: focused.matches(own),
        kinds: stops.filter((kind) => focused.matches(kind)),
      };
    },
    [inside, OWN, TAB_STOPS] as const,
  );

const transparent = (colour: string): boolean => channels(colour)[3] === 0;

// What is wrong with the ring of the focused `element`, by name: THEME-70's four properties and the contrast against
// the colour beside it (the nearest opaque-painting ancestor's, else the page's: the root's, else Canvas)
async function ringFailures(
  page: Page,
  name: string,
  element: ElementHandle,
  want: Want,
  inside = false,
): Promise<string[]> {
  const ring = await read(element, inside);
  const wrong: string[] = [];
  if (ring.style !== "solid") wrong.push(`outline-style ${ring.style}`);
  if (!(ring.width >= 2)) wrong.push(`outline-width ${ring.width}`);
  const offset = inside ? -4 : 1;
  if (ring.offset !== offset)
    wrong.push(`outline-offset ${ring.offset}, not ${offset}`);
  if (ring.colour !== want.colour)
    wrong.push(`outline-color ${ring.colour}, not ${want.colour}`);
  const painted = ring.chain.find((colour) => !transparent(colour));
  const beside = painted ?? (await computed(page, "Canvas"));
  if (channels(beside)[3] !== 1)
    wrong.push(`the colour beside it, ${beside}, is translucent`);
  else if (channels(ring.colour)[3] === 1) {
    const ratio = contrast(ring.colour, beside);
    if (ratio < 3)
      wrong.push(
        `contrast ${ratio.toFixed(2)} of ${ring.colour} on ${beside}, under 3`,
      );
  }
  const failures = wrong.length > 0 ? [`${name}: ${wrong.join("; ")}`] : [];
  return failures;
}

// The check A11Y-45's walk hands each Tab stop to: the component's own stops only (an application's control in a cell,
// an action or a panel is not among them), counted in `seen`, with the kinds of THEME-70's Tab stops they are
const ringEach =
  (page: Page, want: Want, seen: string[], kinds: Set<string>): Each =>
  async (name, element) => {
    const { component, listed, kinds: its } = await read(element, false);
    if (!component) return [];
    // A stop of the component that THEME-70 does not list is a control the statement (and the rule) misses
    if (!listed)
      return [
        `${name}: inside the component but not among THEME-70's elements`,
      ];
    seen.push(name);
    for (const kind of its) kinds.add(kind);
    // A separator draws its ring inside its own box (THEME-71)
    const inside = await element.evaluate((e: Element) =>
      e.matches(".sdt-separator"),
    );
    return ringFailures(page, name, element, want, inside);
  };

async function start(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(page.locator("table tbody tr").first()).toBeVisible();
}

async function selectFirst(page: Page): Promise<void> {
  const box = page.getByRole("checkbox", { name: "Select r1", exact: true });
  await box.check();
  await expect(box).toBeChecked();
}

// Opens the dialog by Enter on its trigger, so the walk starts with keyboard focus inside it
async function openByKey(page: Page, name: string) {
  const dialogs = page.getByRole("dialog");
  if (name === CODE_LINE) {
    await page.getByRole("button", { name: "Columns", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(dialogs).toBeVisible();
    // Opening moves focus into the dialog; a press before that would find the focus moved from under it
    await expect
      .poll(() =>
        dialogs.evaluate((element) => element.contains(document.activeElement)),
      )
      .toBe(true);
    // By key, so the keyboard stays the last input and the control focused again below matches :focus-visible
    await more(page, "Code").focus();
    await page.keyboard.press("Enter");
    await expect(
      more(page, "Code"),
      "could not check: Code's line did not open",
    ).toHaveAttribute("aria-expanded", "true");
    // Back to the dialog's first control, so the walk takes every button of the line
    await dialogs
      .locator("input, button")
      .first()
      .evaluate((element) => (element as HTMLElement).focus());
    return dialogs;
  }
  await page.getByRole("button", { name, exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(dialogs).toBeVisible();
  await expect
    .poll(() =>
      dialogs.evaluate((element) => element.contains(document.activeElement)),
    )
    .toBe(true);
  return dialogs;
}

// Focuses by script an element that a key press has just preceded, so `:focus-visible` holds for it (as A11Y-28's and
// A11Y-30's hand-over leaves it); the element gets `tabindex="-1"` first where the page gives it none
async function focusAfterKey(
  page: Page,
  browserName: string,
  element: ElementHandle,
): Promise<void> {
  await page.keyboard.press(tabKey(browserName));
  await element.evaluate((target: Element) => {
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    (target as HTMLElement).focus({ preventScroll: true });
  });
  await expect
    .poll(
      () =>
        element.evaluate(
          (target: Element) =>
            document.activeElement === target &&
            target.matches(":focus-visible"),
        ),
      "could not check: the element is not focused with :focus-visible",
    )
    .toBe(true);
}

// Name's sort button, focused by script after a key press
async function focusSortButton(page: Page, browserName: string) {
  const element = await page
    .getByRole("columnheader", { name: /^Name/ })
    .getByRole("button", { name: /^Name/ })
    .elementHandle();
  if (element === null) throw new Error("could not check: no sort button");
  await focusAfterKey(page, browserName, element);
  return element;
}

// The computed ring of an element: its style, width and colour
const ringOf = (element: ElementHandle) =>
  element.evaluate((e: Element) => {
    const style = getComputedStyle(e);
    return {
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth),
      colour: style.outlineColor,
    };
  });

const handle = async (page: Page, selector: string) => {
  const found = page.locator(selector);
  await expect(found, `could not check: ${selector} is not unique`).toHaveCount(
    1,
  );
  const element = await found.elementHandle();
  if (element === null) throw new Error(`could not check: no ${selector}`);
  return element;
};

const SET_LIGHT = "#1d4ed8";
const SET_DARK = "#93c5fd";
const TEXT_DARK = "#f1f5f9";

type View = {
  name: string;
  url: string;
  // Gets the page into the view and returns the ring's colour as the page computes it
  prepare: (page: Page) => Promise<string>;
  // The page's own controls the walk crosses are in `main`; dialogs only where the page has their triggers
  dialogs: boolean;
};
const scheme = (value: string) => async (page: Page) => {
  await page.evaluate((name) => {
    document.documentElement.style.colorScheme = name;
  }, value);
  await expect
    .poll(
      () =>
        page.evaluate(
          () => getComputedStyle(document.documentElement).colorScheme,
        ),
      "could not check: the colour scheme did not apply",
    )
    .toBe(value);
  return computed(page, "CanvasText");
};
const VIEWS: View[] = [
  {
    name: "the light view, the first row selected",
    url: "/full.html?tokens=light",
    prepare: async (page) => {
      await selectFirst(page);
      return computed(page, SET_LIGHT);
    },
    dialogs: true,
  },
  {
    name: "the dark view, the first row selected",
    url: "/full.html?tokens=dark",
    prepare: async (page) => {
      await selectFirst(page);
      return computed(page, SET_DARK);
    },
    dialogs: true,
  },
  {
    name: "the example page with the dark set, --sdt-focus removed, no color-scheme",
    url: "/example.html",
    prepare: async (page) => {
      await page.evaluate(() => {
        document.documentElement.dataset.theme = "dark";
        document.documentElement.style.setProperty("--sdt-focus", "initial");
      });
      await expect
        .poll(
          () =>
            page.evaluate(() => ({
              focus: getComputedStyle(document.documentElement)
                .getPropertyValue("--sdt-focus")
                .trim(),
              text: getComputedStyle(document.documentElement)
                .getPropertyValue("--sdt-text")
                .trim(),
              scheme: getComputedStyle(document.documentElement).colorScheme,
            })),
          "could not check: the view is not the dark set without --sdt-focus",
        )
        .toEqual({ focus: "", text: TEXT_DARK, scheme: "normal" });
      return computed(page, TEXT_DARK);
    },
    dialogs: false,
  },
  {
    name: "the no-token view, a light color-scheme",
    url: "/full.html?tokens=none",
    prepare: scheme("light"),
    dialogs: true,
  },
  {
    name: "the no-token view, a dark color-scheme",
    url: "/full.html?tokens=none",
    prepare: scheme("dark"),
    dialogs: true,
  },
];

// @spec("THEME-70")
test.describe("THEME-70", () => {
  // A walk of every control and four dialogs on one load: 120 s, as THEME-43's, not the default 30
  test.describe.configure({ timeout: 120_000 });

  for (const view of VIEWS) {
    test(`${view.name}: every Tab stop of the component, each dialog opened in turn, shows the ring`, async ({
      page,
      browserName,
    }) => {
      await start(page, view.url);
      const colour = await view.prepare(page);
      const seen: string[] = [];
      const kinds = new Set<string>();
      const each = ringEach(page, { colour }, seen, kinds);
      await page
        .locator("h1, body")
        .first()
        .click({ position: { x: 1, y: 1 } });
      const expected = await shown(page.locator("main"));
      const main = await walk(page, page.locator("main"), tabKey(browserName), {
        indicator: false,
        each,
      });
      const failures = [...main.failures];
      // Every control in the Tab order was reached, and every kind of THEME-70's Tab stops the page shows was read
      expect(main.missed, "controls the walk did not reach").toEqual([]);
      expect(
        expected.filter((kind) => !kinds.has(kind)),
        "kinds shown but never read",
      ).toEqual([]);
      expect(
        seen.length,
        "could not check: the walk read no stop of the component",
      ).toBeGreaterThan(5);
      if (view.dialogs)
        for (const name of [...DIALOGS, CODE_LINE]) {
          await test.step(`the dialog of "${name}"`, async () => {
            const dialog = await openByKey(page, name);
            const before = seen.length;
            const inDialog = await shown(dialog);
            kinds.clear();
            const found = await walk(page, dialog, tabKey(browserName), {
              indicator: false,
              each,
            });
            failures.push(...found.failures.map((line) => `${name}: ${line}`));
            expect(found.missed, `${name}: controls not reached`).toEqual([]);
            expect(
              inDialog.filter((kind) => !kinds.has(kind)),
              `${name}: kinds shown but never read`,
            ).toEqual([]);
            expect(
              seen.length - before,
              `could not check: the walk of "${name}" read no stop`,
            ).toBeGreaterThan(0);
            await expect(dialog).toHaveCount(0);
          });
        }
      expect(failures).toEqual([]);
    });

    test(`${view.name}: the region, the table and the skip link's target, focused by script after a key press, show the ring`, async ({
      page,
      browserName,
    }) => {
      await start(page, view.url);
      const colour = await view.prepare(page);
      const failures: string[] = [];
      // The region draws its ring outside; the table's ring is the region's, and the table draws none of its own
      // (THEME-71: inside the region the cells would cover it)
      const region = await handle(page, ".sdt-region");
      await focusAfterKey(page, browserName, region);
      failures.push(
        ...(await ringFailures(page, "the region", region, { colour })),
      );
      const table = await handle(page, "table.sdt-table");
      await focusAfterKey(page, browserName, table);
      if (
        (await table.evaluate(
          (e: Element) => getComputedStyle(e).outlineStyle,
        )) !== "none"
      )
        failures.push("the table: an outline of its own");
      failures.push(
        ...(await ringFailures(page, "the table, on the region", region, {
          colour,
        })),
      );
      const target = await handle(page, 'div[id$="-end"][tabindex="-1"]');
      await focusAfterKey(page, browserName, target);
      failures.push(
        ...(await ringFailures(page, "the skip link's target", target, {
          colour,
        })),
      );
      expect(failures).toEqual([]);
    });
  }

  // The buttons the status line shows: "Cancel" once a load has run 6 s, "Try again" in the stopped state, each in the
  // light view with its tokens. They are Tab stops of the component, so they carry the ring like the other buttons
  for (const [status, name] of [
    ["loading", "Cancel"],
    ["stopped", "Try again"],
  ] as const)
    test(`status '${status}': "${name}", focused after a key press, shows the ring`, async ({
      page,
      browserName,
    }) => {
      await openPaused(page, `/full.html?tokens=light&status=${status}`);
      if (status === "loading") await page.clock.runFor(6000);
      const button = page.getByRole("button", { name, exact: true });
      await expect(button).toBeVisible();
      const element = await button.elementHandle();
      if (element === null) throw new Error(`could not check: no ${name}`);
      await focusAfterKey(page, browserName, element);
      const colour = await computed(page, SET_LIGHT);
      await expect
        .poll(() => ringFailures(page, name, element, { colour }))
        .toEqual([]);
    });

  // The grip sits in a header cell of the columns page (no tokens: CanvasText), under a light and a dark scheme
  for (const value of ["light", "dark"])
    test(`a grip, focused by script after a key press, shows the ring: the no-token view, a ${value} color-scheme`, async ({
      page,
      browserName,
    }) => {
      await page.goto("/columns.html");
      await expect(page.getByRole("columnheader")).toHaveCount(3);
      const colour = await scheme(value)(page);
      const grip = await page
        .getByRole("columnheader")
        .first()
        .locator("[data-sdt-grip]")
        .elementHandle();
      if (grip === null) throw new Error("could not check: no grip");
      await focusAfterKey(page, browserName, grip);
      await expect
        .poll(() => ringFailures(page, "the grip", grip, { colour }))
        .toEqual([]);
    });

  // The column chooser in the light view: an entry's grip and the dialog itself, each focused by script after a key
  // press (a press inside the dialog that lands on no control focuses the dialog, FILT-36), on its background
  test("the light view: the column chooser's grip and the dialog itself, focused by script after a key press, show the ring", async ({
    page,
    browserName,
  }) => {
    await start(page, "/full.html?tokens=light");
    const colour = await computed(page, SET_LIGHT);
    const dialog = await openByKey(page, "Columns");
    const failures: string[] = [];
    const grip = await dialog
      .locator("[data-sdt-grip]")
      .first()
      .elementHandle();
    if (grip === null)
      throw new Error("could not check: no grip in the chooser");
    await focusAfterKey(page, browserName, grip);
    failures.push(
      ...(await ringFailures(page, "the chooser's grip", grip, { colour })),
    );
    const own = await dialog.elementHandle();
    if (own === null) throw new Error("could not check: no dialog");
    await focusAfterKey(page, browserName, own);
    failures.push(
      ...(await ringFailures(page, "the chooser", own, { colour })),
    );
    expect(failures).toEqual([]);
  });

  // THEME-10's host pages: a framework's reset of the search box's offset (Bootstrap's `[type=search]`) loses
  for (const host of ["none", "bootstrap"])
    test(`the ${host} host: the search box's outline-offset is 1 px while it matches :focus-visible`, async ({
      page,
      browserName,
    }) => {
      await page.goto(`/host-${host}.html?controls`);
      const search = page.getByRole("searchbox");
      await expect(search).toHaveCount(1);
      const element = await search.elementHandle();
      if (element === null) throw new Error("could not check: no search box");
      // The host's own reset is in force on a search field outside the component (Bootstrap's -2 px)
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const probe = document.createElement("input");
              probe.type = "search";
              document.body.append(probe);
              const offset = getComputedStyle(probe).outlineOffset;
              probe.remove();
              return offset;
            }),
          "could not check: the host's reset is not the one this row is about",
        )
        .toBe(host === "bootstrap" ? "-2px" : "0px");
      await focusAfterKey(page, browserName, element);
      await expect
        .poll(() => element.evaluate((e) => getComputedStyle(e).outlineOffset))
        .toBe("1px");
    });

  // The rule is appended to the site's own stylesheet, which the page loads before the package's (as SEL-14's note
  // is), so it wins by its weight, not by its place
  test("an application's rule `.app :focus-visible { outline-color }` recolours a sort button's ring and keeps it solid", async ({
    page,
    browserName,
  }) => {
    await page.route("**/assets/app-*.css", async (route) => {
      const answer = await route.fetch();
      await route.fulfill({
        response: answer,
        body: `${await answer.text()}\n.app :focus-visible { outline-color: rgb(255, 0, 0) }`,
      });
    });
    await start(page, "/full.html?tokens=light");
    await page.evaluate(() => document.body.classList.add("app"));
    const { style, colour } = await ringOf(
      await focusSortButton(page, browserName),
    );
    expect({ style, colour }).toEqual({
      style: "solid",
      colour: "rgb(255, 0, 0)",
    });
  });

  test("under forced colours the ring is a system colour, not the token", async ({
    page,
    browserName,
  }, testInfo) => {
    // Stated limit: Playwright's Firefox paints stand-in colours under its emulation (record 012) and WebKit has none
    // (A11Y-11)
    if (testInfo.project.name !== "chromium") return;
    await start(page, "/full.html?tokens=light");
    await page.emulateMedia({ forcedColors: "active" });
    await expect
      .poll(() =>
        page.evaluate(() => matchMedia("(forced-colors: active)").matches),
      )
      .toBe(true);
    const ring = await ringOf(await focusSortButton(page, browserName));
    // The component's own ring is drawn (not the browser's), and the engine has replaced its colour
    expect(ring.style).toBe("solid");
    expect(ring.width).toBeGreaterThanOrEqual(2);
    // Chromium's emulation forces the colour to the system's highlight (MEASURED, #922), which differs from its text
    // colour there, so the equality tells the two apart
    const highlight = await computed(page, "Highlight");
    const [text, light] = [
      await computed(page, "CanvasText"),
      await computed(page, SET_LIGHT),
    ];
    expect(highlight).not.toBe(text);
    expect(ring.colour).not.toBe(light);
    expect(ring.colour).toBe(highlight);
  });
});
