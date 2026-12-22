// THEME-10, THEME-11, THEME-16, THEME-26, THEME-51, THEME-52, SORT-25 and PAGE-36: the table and its controls look the
// same whatever the application loaded first.
// Each host is its own page load: the package's stylesheet alone, or Bootstrap 5.3's compiled CSS first; the controls'
// statements run on the Tailwind 4 app with Preflight too (CONTROL_HOSTS), the third host of PRD-T11 (a).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pressMore } from "./columns-page.ts";
import { computed, contrast, EDGE, STRIPE } from "./colours.ts";
import { cellPadding, expectTheme10 } from "./theme-table.ts";
import { readOnce } from "./exempt.ts";
import { canHover, hoverSettled, openBy } from "./reads.ts";

// The package's stylesheet is served as the file the package ships, unbundled, beside the application's file
const PACKAGE_SHEET = "/sdt/styles.css";
const APP_SHEET = "/host-app.css";
const HOSTS = [
  { name: "none", page: "none", before: [] as string[] },
  {
    name: "Bootstrap 5.3",
    page: "bootstrap",
    before: ["/vendor/bootstrap.min.css"],
  },
];

const sheetsOf = (page: Page) =>
  page.evaluate(() =>
    [...document.styleSheets].map(
      (sheet) => new URL(sheet.href ?? "").pathname,
    ),
  );

// @spec("THEME-10")
test.describe("THEME-10", () => {
  for (const host of HOSTS)
    for (const rows of [2, 0]) {
      test(`on the ${host.name} host with ${rows} rows: the stylesheets are in order and every named property has its value`, async ({
        page,
      }) => {
        await page.goto(`/host-${host.page}.html?rows=${rows}`);
        await expect(
          page.getByRole("table", { name: "Orders" }),
        ).toBeAttached();
        await expect
          .poll(() => sheetsOf(page))
          .toEqual([...host.before, PACKAGE_SHEET]);
        await expectTheme10(page, rows);
      });
    }
  for (const host of HOSTS)
    test(`on the ${host.name} host: the header cells stay bold under a reset that gives th its parent's font`, async ({
      page,
    }) => {
      // The application file of THEME-11's pages holds `th { font-weight: inherit }`; an element rule loses to the
      // stylesheet's one class in any load order, so this page's order stands for a reset loaded first too
      await page.goto(`/host-${host.page}-app.html?app`);
      await expect(page.getByRole("table", { name: "Orders" })).toBeAttached();
      await expect
        .poll(() =>
          page
            .getByRole("table", { name: "Orders" })
            .getByRole("columnheader")
            .evaluateAll((cells) =>
              cells.map((cell) => getComputedStyle(cell).fontWeight),
            ),
        )
        .toEqual(["700", "700"]);
    });
});

// THEME-11's application background (site/public/host-app.css) and the stripe's fallback (THEME-62)
const APP_BACKGROUND = "rgb(255, 240, 200)";
const MARK = "rgb(200, 230, 255)";
const cellBackgrounds = (page: Page, name: string): Promise<string[]> =>
  page
    .getByRole("region", { name })
    .getByRole("cell")
    .evaluateAll((cells) =>
      cells.map((cell) => getComputedStyle(cell).backgroundColor),
    );

// @spec("THEME-11")
test.describe("THEME-11", () => {
  for (const host of ["none", "bootstrap"]) {
    test(`on the ${host} host: an application rule of a class and an element overrides the cell padding`, async ({
      page,
    }) => {
      await page.goto(`/host-${host}-app.html?app`);
      await expect(page.getByRole("table", { name: "Orders" })).toBeAttached();
      await expect
        .poll(() => sheetsOf(page))
        .toEqual([
          ...(host === "none" ? [] : ["/vendor/bootstrap.min.css"]),
          PACKAGE_SHEET,
          APP_SHEET,
        ]);
      // Four body cells each: two rows of two columns
      await expect
        .poll(() => cellPadding(page, "Orders table"))
        .toEqual(Array(4).fill(["4px", "4px", "4px", "4px"]));
      await expect
        .poll(() => cellPadding(page, "Other table"))
        .toEqual(Array(4).fill(["8px", "10px", "8px", "10px"]));
      // The same file's background: over the stripe (r1) and the surface (r2) in the first table only (THEME-62)
      const stripe = await computed(page, STRIPE);
      const surface = await computed(page, "Canvas");
      await expect
        .poll(() => cellBackgrounds(page, "Orders table"))
        .toEqual(Array(4).fill(APP_BACKGROUND));
      await expect
        .poll(() => cellBackgrounds(page, "Other table"))
        .toEqual([stripe, stripe, surface, surface]);
    });
  }
  test("an application rule of one class from rowClass and cellClass, loaded before the stylesheet, overrides the stripe and the surface", async ({
    page,
  }) => {
    await page.goto("/host-none-app-first.html?mark");
    await expect(page.getByRole("table", { name: "Orders" })).toBeAttached();
    await expect.poll(() => sheetsOf(page)).toEqual([APP_SHEET, PACKAGE_SHEET]);
    // r1 (striped) marked by its row, r2's Name cell by its cell; r2's Id cell keeps the surface
    const surface = await computed(page, "Canvas");
    await expect
      .poll(() => cellBackgrounds(page, "Orders table"))
      .toEqual([MARK, MARK, surface, MARK]);
    // Under the pointer the marks stay; r2's unmarked Id cell shows the hover surface (THEME-63)
    const cells = page
      .getByRole("region", { name: "Orders table" })
      .getByRole("cell");
    await cells.nth(0).hover();
    await expect
      .poll(() => cells.nth(0).evaluate((td) => td.matches(":hover")))
      .toBe(true);
    await expect(
      readOnce(async () =>
        (await cellBackgrounds(page, "Orders table")).slice(0, 2),
      ),
    ).resolves.toEqual([MARK, MARK]);
    await cells.nth(3).hover();
    const hover = await computed(
      page,
      "color-mix(in srgb, CanvasText 8%, Canvas)",
    );
    await expect
      .poll(async () => (await cellBackgrounds(page, "Orders table")).slice(2))
      .toEqual([hover, MARK]);
  });
});

// The application file's .app-token (site/public/host-app.css) sets the row tokens and the inline cell padding token;
// ?token gives it to r1's row by rowClass and to r2's Name cell by cellClass
const TOKEN_SURFACE = "rgb(20, 40, 60)";
const TOKEN_TEXT = "rgb(240, 240, 240)";
const cellLooks = (page: Page): Promise<string[][]> =>
  page
    .getByRole("region", { name: "Orders table" })
    .getByRole("cell")
    .evaluateAll((cells) =>
      cells.map((cell) => {
        const style = getComputedStyle(cell);
        return [style.backgroundColor, style.color, style.paddingInlineStart];
      }),
    );

test.describe("PRD-D9, tokens set by a hook class", () => {
  for (const [page, order] of [
    ["host-none-app", "after"],
    ["host-none-app-first", "before"],
  ])
    test(`in a file loaded ${order} the stylesheet: a row class's tokens reach the row's cells; a cell class's reach only what the cell reads`, async ({
      page: tab,
    }) => {
      await tab.goto(`/${page}.html?token`);
      await expect(tab.getByRole("table", { name: "Orders" })).toBeAttached();
      const surface = await computed(tab, "Canvas");
      const text = await computed(tab, "CanvasText");
      // r1 (Id, Name) by its row: surface, text and padding; r2's Name cell by its cell: the padding only, as the
      // surface and text tokens are read on the row; r2's Id cell keeps the stylesheet's
      await expect
        .poll(() => cellLooks(tab))
        .toEqual([
          [TOKEN_SURFACE, TOKEN_TEXT, "3px"],
          [TOKEN_SURFACE, TOKEN_TEXT, "3px"],
          [surface, text, "10px"],
          [surface, text, "3px"],
        ]);
    });
});

// The computed text-align of a column's header cell and its data cells in the table "Orders"
const alignOf = (page: Page, label: string): Promise<string[]> =>
  page.getByRole("table", { name: "Orders" }).evaluate((table, name) => {
    const heads = [...table.querySelectorAll("thead th")];
    const at = heads.findIndex((th) => th.textContent?.trim() === name);
    const cells = [...table.querySelectorAll("tbody tr")].map(
      (tr) => tr.children[at],
    );
    return [heads[at], ...cells].map((cell) =>
      cell ? getComputedStyle(cell).textAlign : "none",
    );
  }, label);

// @spec("THEME-26")
test.describe("THEME-26", () => {
  for (const [align, expected] of [
    ["absent", "start"],
    ["undefined", "start"],
    ["null", "start"],
    ["start", "start"],
    ["center", "center"],
    ["end", "end"],
  ])
    test(`Code's align ${align}: its header and data cells align ${expected}, Name's start`, async ({
      page,
    }) => {
      await page.goto(`/host-none.html?align=${align}`);
      await expect(page.getByRole("table", { name: "Orders" })).toBeAttached();
      // The header cell and the two data cells
      await expect
        .poll(() => alignOf(page, "Code"))
        .toEqual(Array(3).fill(expected));
      await expect
        .poll(() => alignOf(page, "Name"))
        .toEqual(Array(3).fill("start"));
    });
  for (const align of ["center", "end"])
    test(`Code's align ${align}: its open filter dialog aligns start`, async ({
      page,
    }) => {
      await page.goto(`/host-none.html?align=${align}`);
      await page
        .getByRole("button", { name: "Filter Code", exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveCSS("text-align", "start");
    });
});

// THEME-68: a row header cell looks as a data cell does. The page has the columns Name (rowHeader true) and Code; the
// first body row's cells are found by their place, as Name's cell is a td until it is a th
function fourSides(name: string): string[] {
  return ["top", "right", "bottom", "left"].map((side) =>
    name.replaceAll("*", side),
  );
}
const LOOK = [
  "font-weight",
  "text-align",
  "background-color",
  "color",
  ...fourSides("padding-*"),
  ...fourSides("border-*-width"),
  ...fourSides("border-*-style"),
  ...fourSides("border-*-color"),
];
const firstBodyRow = (page: Page) =>
  page.getByRole("table", { name: "Orders" }).locator("tbody tr").first();

// @spec("THEME-68")
test.describe("THEME-68", () => {
  for (const host of HOSTS) {
    test(`on the ${host.name} host: Name's first data cell is a th that looks as Code's td does, with the same values`, async ({
      page,
    }) => {
      await page.goto(`/host-${host.page}.html?rowheader`);
      const row = firstBodyRow(page);
      const nameCell = row.locator(":scope > :nth-child(1)");
      const codeCell = row.locator(":scope > :nth-child(2)");
      // The precondition: the cell is a row header, so equal looks of two td cells cannot pass
      await expect(nameCell).toHaveJSProperty("tagName", "TH");
      await expect(nameCell).toHaveAttribute("scope", "row");
      await expect(codeCell).toHaveJSProperty("tagName", "TD");
      const code = await codeCell.evaluate(
        (cell, props) =>
          Object.fromEntries(
            props.map((prop) => [
              prop,
              getComputedStyle(cell).getPropertyValue(prop),
            ]),
          ),
        LOOK,
      );
      // The first row is striped (the default), so the surface rule shows: a th it missed would stay transparent
      expect(code["background-color"], "Code's cell is opaque").not.toBe(
        "rgba(0, 0, 0, 0)",
      );
      for (const prop of LOOK)
        await expect(nameCell, prop).toHaveCSS(prop, code[prop]);
    });
    test(`on the ${host.name} host with Name's align end: both cells' text-align is end`, async ({
      page,
    }) => {
      await page.goto(`/host-${host.page}.html?rowheader&align=end`);
      const row = firstBodyRow(page);
      const nameCell = row.locator(":scope > :nth-child(1)");
      await expect(nameCell).toHaveJSProperty("tagName", "TH");
      await expect(nameCell).toHaveCSS("text-align", "end");
      await expect(row.locator(":scope > :nth-child(2)")).toHaveCSS(
        "text-align",
        "end",
      );
    });
  }
  for (const host of HOSTS)
    test(`on the ${host.name} host: the first body row's accessible tree is a rowheader Beta then a cell B-2`, async ({
      page,
    }) => {
      await page.goto(`/host-${host.page}.html?rowheader`);
      await expect(firstBodyRow(page)).toMatchAriaSnapshot(`
        - row:
          - rowheader "Beta"
          - cell "B-2"
      `);
    });
});

// The list page takes the stylesheet through the package's export, as a consumer's application does, beside its own
// Tailwind: its cells have the stylesheet's padding
test("the list page's cells have the stylesheet's padding", async ({
  page,
}) => {
  await page.goto("/");
  const cell = page.getByRole("cell").first();
  await expect(cell).toBeAttached();
  await expect(cell).toHaveCSS("padding", "8px 10px");
});

// THEME-16, THEME-51, SORT-25 and PAGE-36: the controls' literal tables,
// measured on both hosts as THEME-10 measures the table
type Values = Record<string, string>;
const SIDES = ["top", "right", "bottom", "left"];
const sides = (name: string, values: string[]): Values =>
  Object.fromEntries(
    SIDES.map((side, index) => [
      name.replaceAll("*", side),
      values[index % values.length],
    ]),
  );
const CORNERS = ["top-left", "top-right", "bottom-right", "bottom-left"];
const TRANSPARENT = "rgba(0, 0, 0, 0)";
// The fallback of `--sdt-button-background` (PRD-T17; `--sdt-control-border`'s is colours.ts's EDGE), a mix of system
// colours that the test computes on a reference element of the page (systemColour)
const FILL = "color-mix(in srgb, CanvasText 5%, Canvas)";
// A control's values with the given border colour; a button on the line above the table also has a 12 px margin below
// and a fill (THEME-60)
const control = (
  display: string,
  appearance: string,
  edge: string,
  extra: Values = {},
): Values => ({
  display,
  position: "static",
  "box-sizing": "border-box",
  ...sides("margin-*", ["0px"]),
  ...sides("padding-*", ["6px", "10px"]),
  ...sides("border-*-width", ["1px"]),
  ...sides("border-*-style", ["solid"]),
  ...sides("border-*-color", [edge]),
  ...Object.fromEntries(
    CORNERS.map((corner) => [`border-${corner}-radius`, "4px"]),
  ),
  "background-color": TRANSPARENT,
  appearance,
  ...extra,
});
const sortButton: Values = {
  display: "inline-block",
  position: "static",
  "box-sizing": "border-box",
  ...sides("margin-*", ["0px"]),
  ...sides("padding-*", ["0px"]),
  ...sides("border-*-width", ["0px"]),
  ...sides("border-*-style", ["none"]),
  appearance: "none",
  "text-align": "start",
  "min-width": "24px",
  "min-height": "24px",
  "background-color": TRANSPARENT,
};
const nav: Values = {
  display: "block",
  position: "static",
  "box-sizing": "border-box",
  ...sides("margin-*", ["0px"]),
  ...sides("padding-*", ["0px"]),
  ...sides("border-*-width", ["0px"]),
  ...sides("border-*-style", ["none"]),
};

// Each element's computed value of each property the expected values name, and whether its font-family, font-size,
// line-height and color (or the named ones of them) equal its parent's
const FONT = ["font-family", "font-size", "line-height", "color"];
// A filled button's text is its own (--sdt-button-text), not its parent's
const FILLED_FONT = ["font-family", "font-size", "line-height"];
const measured = (locator: Locator, names: string[], font: string[]) =>
  locator.evaluateAll(
    (elements, [wanted, inherited]) =>
      elements.map((element) => {
        const style = getComputedStyle(element);
        const parent = getComputedStyle(element.parentElement as Element);
        return {
          values: Object.fromEntries(
            wanted.map((name) => [name, style.getPropertyValue(name)]),
          ),
          font: inherited.every(
            (name) =>
              style.getPropertyValue(name) === parent.getPropertyValue(name),
          ),
        };
      }),
    [names, font],
  );
async function expectEach(
  locator: Locator,
  expected: Values,
  count: number,
  font = FONT,
) {
  const found = await measured(locator, Object.keys(expected), font);
  expect(found).toEqual(Array(count).fill({ values: expected, font: true }));
}
// Whether the pointer is over the element and whether it has focus
const states = (locator: Locator) =>
  locator.evaluate((element) => ({
    hover: element.matches(":hover"),
    focus: element === document.activeElement,
  }));
// The controls' hosts, the three of PRD-T11 (a): the site's two host pages, their stylesheets loaded in order, and the
// Tailwind 4 app with Preflight importing the stylesheet into a layer (consumer/src/routes/host), hydrated, Preflight live
// on the page. The app is the consumer's production server, which playwright.config.ts serves where scripts/consumer.sh
// has prepared the copy: CI always does; a local run without it leaves this host out, as it leaves consumer.spec.ts out
const PREPARED = existsSync(
  join(resolve(process.env.SDT_CONSUMER_DIR || "reports/consumer"), ".ready"),
);
// Tailwind's Preflight is live: an element no stylesheet of the package styles gets its `border: 0 solid`
const preflight = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement("p"));
    const style = getComputedStyle(probe);
    const found = `${style.borderTopStyle} ${style.borderTopWidth}`;
    probe.remove();
    return found;
  });
const CONTROL_HOSTS = [
  ...HOSTS.map((host) => ({
    name: host.name,
    open: async (page: Page, query: string) => {
      await page.goto(`/host-${host.page}.html?${query}`);
      await expect
        .poll(() => sheetsOf(page))
        .toEqual([...host.before, PACKAGE_SHEET]);
    },
  })),
  ...(PREPARED
    ? [
        {
          name: "Tailwind 4 with Preflight",
          open: async (page: Page, query: string) => {
            await page.goto(`http://127.0.0.1:4174/host?${query}`);
            await expect(page.locator("#svelte-announcer")).toBeAttached({
              timeout: 20_000,
            });
            await expect.poll(() => preflight(page)).toBe("solid 0px");
          },
        },
      ]
    : []),
];

// @spec("THEME-51")
test.describe("THEME-51", () => {
  for (const host of CONTROL_HOSTS) {
    test(`on the ${host.name} host: the badges, "Clear column filters", "Reset table", the filter buttons and the search field have their values`, async ({
      page,
    }) => {
      await host.open(page, "controls");
      await expect(page.getByRole("table", { name: "Orders" })).toBeAttached();
      const edge = await systemColour(page, EDGE);
      const button = control("inline-block", "none", edge);
      // Two badges ("Clear filter ..."), "Clear column filters", "Reset table": on the line above the table
      const toolbar = page.getByRole("button", {
        name: /^(Clear filter |Clear column filters$|Reset table$)/,
      });
      // Items of the root's flex box, so their display is block (THEME-60)
      await expectEach(
        toolbar,
        {
          ...button,
          display: "block",
          "margin-top": "6px",
          "margin-bottom": "6px",
          "background-color": await systemColour(page, FILL),
          color: await systemColour(page, "CanvasText"),
        },
        4,
        FILLED_FONT,
      );
      // A filter button follows its column's label: its start margin is THEME-58's gap, 0.375em of 16 px. It shows its
      // icon without a border (PRD-T17), the pointer outside the table and nothing focused
      const filters = page.getByRole("button", { name: /^Filter / });
      const [hovered, focused] = [filters.first(), filters.last()];
      await page.mouse.move(0, 0);
      await expectEach(
        filters,
        {
          ...button,
          "margin-left": "6px",
          ...sides("border-*-color", [TRANSPARENT]),
        },
        2,
      );
      // Its border shows under the pointer and while it has focus; the pointer moves last, so a scroll the focus might
      // cause cannot take the button from under it, and each state is checked to be the only one of its button
      await expect
        .poll(() => canHover(page), {
          message: "could not check: the device cannot hover",
        })
        .toBe(true);
      await focused.focus();
      await hovered.hover();
      await expect
        .poll(async () => [await states(hovered), await states(focused)], {
          message: "could not check: the two states are not apart",
        })
        .toEqual([
          { hover: true, focus: false },
          { hover: false, focus: true },
        ]);
      await expectEach(hovered, sides("border-*-color", [edge]), 1);
      await expectEach(focused, sides("border-*-color", [edge]), 1);
      await expectEach(
        page.getByRole("searchbox"),
        control("inline-block", "auto", edge),
        1,
      );
      // The token, set on the root element, paints the border; the muted token, set too, does not
      await page.evaluate(() => {
        const root = document.documentElement.style;
        root.setProperty("--sdt-control-border", "rgb(1, 2, 3)");
        root.setProperty("--sdt-control-muted", "rgb(200, 0, 0)");
      });
      const token = sides("border-*-color", ["rgb(1, 2, 3)"]);
      await expectEach(toolbar, token, 4, FILLED_FONT);
      await expectEach(page.getByRole("searchbox"), token, 1);
      await expectEach(hovered, token, 1);
      await expectEach(focused, token, 1);
    });
    test(`on the ${host.name} host: a filter button keeps its border while its dialog is open, focus in the dialog`, async ({
      page,
    }) => {
      await host.open(page, "controls");
      const button = page.getByRole("button", {
        name: "Filter Id",
        exact: true,
      });
      await button.click();
      // The dialog moves focus to its field on its toggle, which can come a frame after it shows
      await expect(
        page.getByRole("dialog", { name: "Id filter" }).getByRole("searchbox"),
      ).toBeFocused();
      await page.mouse.move(0, 0);
      await expect(button).not.toHaveAttribute("aria-expanded");
      await expect
        .poll(() => states(button), {
          message: "could not check: the button is pointed at or focused",
        })
        .toEqual({ hover: false, focus: false });
      await expectEach(
        button,
        sides("border-*-color", [await systemColour(page, EDGE)]),
        1,
      );
    });
    test(`on the ${host.name} host: "Try again" has its values`, async ({
      page,
    }) => {
      await host.open(page, "failed");
      // After the region: 12 px above it, none below (THEME-60)
      await expectEach(
        page.getByRole("button", { name: "Try again" }),
        control("block", "none", await systemColour(page, EDGE), {
          "margin-top": "12px",
          "background-color": await systemColour(page, FILL),
          color: await systemColour(page, "CanvasText"),
        }),
        1,
        FILLED_FONT,
      );
    });
    test(`on the ${host.name} host: "Cancel", a flex item of the status line, has its values`, async ({
      page,
    }) => {
      await page.clock.install();
      await host.open(page, "loading");
      await page.clock.runFor(6000);
      await expectEach(
        page.getByRole("button", { name: "Cancel" }),
        control("block", "none", await systemColour(page, EDGE)),
        1,
      );
    });
    test(`on the ${host.name} host: the progress indicator has its values and spans the status line`, async ({
      page,
    }) => {
      await page.clock.install();
      await host.open(page, "loading");
      await page.clock.runFor(6000);
      const bar = page.locator("[data-sdt-progress]");
      // A bar drawn at its foot: out of the flow, no margin or padding, the 0.25em rule in the page text colour
      await expectEach(
        bar,
        {
          position: "absolute",
          ...sides("margin-*", ["0px"]),
          ...sides("padding-*", ["0px"]),
          "border-bottom-width": "4px",
          "border-bottom-style": "solid",
          "border-bottom-color": await systemColour(page, "CanvasText"),
        },
        1,
        [],
      );
      // Its box is the 4 px rule across the status line's whole width, whatever box-sizing the host sets
      // (layout sizes: the bar's own animation scales it from 0 by a transform, which a bounding box would include)
      await expect
        .poll(() =>
          bar.evaluate((element) => {
            const own = element as HTMLElement;
            const line = element.parentElement as HTMLElement;
            return {
              height: own.offsetHeight,
              fullWidth: own.offsetWidth === line.offsetWidth,
              // The bar's lower edge against the status line's padding box: it sits at the foot
              foot: own.offsetTop + own.offsetHeight - line.clientHeight,
            };
          }),
        )
        .toEqual({ height: 4, fullWidth: true, foot: 0 });
    });
  }
});

// On a device that cannot hover (`hasTouch` gives `(hover: none)` in the three engines), the pointer over a filter
// button shows no border: a tap would leave it on the tapped button
// @spec("THEME-51")
test.describe("THEME-51, a device that cannot hover", () => {
  test.use({ hasTouch: true });
  for (const host of CONTROL_HOSTS)
    test(`on the ${host.name} host: the pointer over a filter button shows no border`, async ({
      page,
    }) => {
      await host.open(page, "controls");
      await expect
        .poll(() => canHover(page), {
          message: "could not check: the device can hover",
        })
        .toBe(false);
      const button = page.getByRole("button", { name: /^Filter / }).first();
      await hoverSettled(page, button);
      await expectEach(button, sides("border-*-color", [TRANSPARENT]), 1);
    });
});

// @spec("THEME-51")
test.describe("THEME-51, the fill's own text", () => {
  for (const host of CONTROL_HOSTS)
    test(`on the ${host.name} host: on a page that themes itself dark with no colour scheme, the filled buttons' text reads on their fill`, async ({
      page,
    }) => {
      await host.open(page, "controls");
      await page.evaluate(() => {
        document.body.style.background = "rgb(17, 17, 17)";
        document.body.style.color = "rgb(255, 255, 255)";
      });
      const pairs = await page
        .getByRole("button", {
          name: /^(Clear filter |Clear column filters$|Reset table$)/,
        })
        .evaluateAll((buttons) =>
          buttons.map((button) => {
            const style = getComputedStyle(button);
            return [style.color, style.backgroundColor];
          }),
        );
      expect(pairs).toHaveLength(4);
      for (const [text, fill] of pairs)
        expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
    });
});

// THEME-10's properties of the region as one box per element kind (THEME-16, and THEME-52's option boxes)
const box = (
  display: string,
  margin: string[],
  padding: string[],
  border: [string, string],
  extra: Values = {},
): Values => ({
  display,
  position: "static",
  "box-sizing": "border-box",
  ...sides("margin-*", margin),
  ...sides("padding-*", padding),
  ...sides("border-*-width", [border[0]]),
  ...sides("border-*-style", [border[1]]),
  ...extra,
});
const NONE: [string, string] = ["0px", "none"];
const LINE: [string, string] = ["1px", "solid"];
// A system colour as the page computes it: the value of an element the test gives the colour through the CSSOM (the
// engines and platforms differ, and the site's CSP refuses a style attribute but allows the CSSOM)
const systemColour = (page: Page, name: string) => computed(page, name);
// The px from each box's inline end to the first letter of its label's text, in a dialog's option labels
const textAfterBox = (dialog: Locator) =>
  dialog.locator("label:has(input[type=checkbox])").evaluateAll((labels) =>
    labels.map((label) => {
      const box = label.querySelector("input")?.getBoundingClientRect();
      const text = [...label.childNodes].find(
        (node): node is Text => node instanceof Text && /\S/.test(node.data),
      );
      if (box === undefined || text === undefined)
        throw new Error("could not check: a label without its box or text");
      const range = document.createRange();
      const first = text.data.search(/\S/);
      range.setStart(text, first);
      range.setEnd(text, first + 1);
      return (range.getBoundingClientRect().left - box.right).toFixed(1);
    }),
  );
// The dialogs' shadow in the given colour (THEME-52), as the page computes it on a reference element, as a system
// colour; its fallback colour by default
const shadow = (
  page: Page,
  colour = "color-mix(in srgb, CanvasText 18%, transparent)",
) =>
  page.evaluate((value) => {
    const element = document.createElement("div");
    element.style.boxShadow = `0 4px 16px ${value}`;
    document.body.append(element);
    const found = getComputedStyle(element).boxShadow;
    element.remove();
    return found;
  }, colour);

// @spec("THEME-52")
test.describe("THEME-52", () => {
  const dialogs = [
    { kind: "text filter's", button: "Filter Id", name: "Id filter" },
    {
      kind: "categorical filter's",
      button: "Filter Name",
      name: "Name filter",
    },
  ];
  for (const host of CONTROL_HOSTS)
    for (const { kind, button, name } of dialogs)
      test(`on the ${host.name} host: the open ${kind} dialog, its options and its field have their values`, async ({
        page,
      }) => {
        await host.open(page, "controls");
        await page.getByRole("button", { name: button, exact: true }).click();
        const dialog = page.getByRole("dialog", { name, exact: true });
        await expect(dialog).toBeVisible();
        const canvas = await systemColour(page, "Canvas");
        const text = await systemColour(page, "CanvasText");
        await expectEach(
          dialog,
          {
            "box-sizing": "border-box",
            ...sides("padding-*", ["12px"]),
            "box-shadow": await shadow(page),
            ...sides("border-*-width", ["1px"]),
            ...sides("border-*-style", ["solid"]),
            ...sides("border-*-color", [await systemColour(page, EDGE)]),
            ...Object.fromEntries(
              CORNERS.map((corner) => [`border-${corner}-radius`, "4px"]),
            ),
            "background-color": canvas,
            color: text,
          },
          1,
          [],
        );
        // The text filter has a field and no option, the categorical one its one option "Active"
        await expectEach(
          dialog.locator("label:has(input[type=checkbox])"),
          { display: "flex", "align-items": "center", "min-height": "24px" },
          kind.startsWith("text") ? 0 : 1,
          [],
        );
        // The option's box with no margin and its label's font, and its text 0.5rem after it, whatever the host's reset
        await expectEach(
          dialog.getByRole("checkbox"),
          box("block", ["0px"], ["0px"], NONE, { appearance: "auto" }),
          kind.startsWith("text") ? 0 : 1,
          FILLED_FONT,
        );
        await expect
          .poll(() => textAfterBox(dialog))
          .toEqual(kind.startsWith("text") ? [] : ["8.0"]);
        await expectEach(
          dialog.getByRole("searchbox"),
          control("inline-block", "auto", await systemColour(page, EDGE)),
          kind.startsWith("text") ? 1 : 0,
        );
        // The shadow's fallback follows the colour scheme: under the dark one it is the dark scheme's mix, not the light's
        const light = await shadow(page);
        await page.evaluate(() => {
          document.documentElement.style.colorScheme = "dark";
        });
        const dark = await shadow(page);
        expect(
          dark,
          "could not check: the schemes' shadows are alike",
        ).not.toBe(light);
        await expectEach(dialog, { "box-shadow": dark }, 1, []);
        await page.evaluate(() => {
          document.documentElement.style.colorScheme = "";
        });
        // The four tokens, set on the root element, paint the dialog; the muted token, set too, does not
        await page.evaluate(() => {
          const root = document.documentElement.style;
          root.setProperty("--sdt-dialog-background", "rgb(4, 5, 6)");
          root.setProperty("--sdt-dialog-text", "rgb(7, 8, 9)");
          root.setProperty("--sdt-control-border", "rgb(1, 2, 3)");
          root.setProperty("--sdt-control-muted", "rgb(200, 0, 0)");
          root.setProperty("--sdt-dialog-shadow", "rgb(10, 11, 12)");
        });
        await expectEach(
          dialog,
          {
            "background-color": "rgb(4, 5, 6)",
            color: "rgb(7, 8, 9)",
            ...sides("border-*-color", ["rgb(1, 2, 3)"]),
            "box-shadow": await shadow(page, "rgb(10, 11, 12)"),
          },
          1,
          [],
        );
      });
  // A dialog's content, on the page whose Status filter has an option of one word longer than the dialog
  async function openStatus(page: Page) {
    await page.goto("/filter-dialog.html?longoption");
    await page
      .getByRole("button", { name: "Filter Status", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Status filter",
      exact: true,
    });
    await expect(
      dialog.getByRole("checkbox"),
      "could not check: the dialog lacks the long option",
    ).toHaveCount(3);
    return dialog;
  }
  test.describe("a long option at 320 px wide", () => {
    test.use({ viewport: { width: 320, height: 800 } });
    test("an option of one word longer than the dialog wraps, and the dialog does not scroll sideways", async ({
      page,
    }) => {
      const dialog = await openStatus(page);
      await expect
        .poll(() =>
          dialog.evaluate((element) => {
            const label = element.querySelectorAll("label")[2] as Element;
            const range = document.createRange();
            range.selectNodeContents(label);
            const lines = new Set(
              [...range.getClientRects()]
                .filter((rect) => rect.height > 0 && rect.width > 20)
                .map((rect) => Math.round(rect.top)),
            );
            return {
              sideways: element.scrollWidth - element.clientWidth,
              wraps: lines.size > 1,
            };
          }),
        )
        .toEqual({ sideways: 0, wraps: true });
    });
  });
  // The dialog is a child of the header cell, whose weight is the header's alone
  test("a filter dialog's options have the page's text weight, not the header cell's", async ({
    page,
  }) => {
    const dialog = await openStatus(page);
    await expect(
      page.getByRole("columnheader", { name: "Status" }),
      "could not check: the header cell is not bold",
    ).toHaveCSS("font-weight", "700");
    for (const label of await dialog.locator("label").all())
      await expect(label).toHaveCSS("font-weight", "400");
  });
  // The field fills the dialog's width, its label above it, and the dialog never scrolls sideways
  for (const width of [320, 1280])
    test.describe(`at ${String(width)} px wide`, () => {
      test.use({ viewport: { width, height: 800 } });
      for (const host of CONTROL_HOSTS)
        test(`on the ${host.name} host: the text filter's field fills its dialog, under its label`, async ({
          page,
        }) => {
          await host.open(page, "controls");
          await page
            .getByRole("button", { name: "Filter Id", exact: true })
            .click();
          const dialog = page.getByRole("dialog", {
            name: "Id filter",
            exact: true,
          });
          await expect(dialog.getByRole("searchbox")).toBeVisible();
          const found = await dialog.evaluate((element) => {
            const field = element.querySelector("input[type=search]");
            const label = element.querySelector("label");
            if (field === null || label === null)
              throw new Error("could not check: no field or no label");
            const style = getComputedStyle(element);
            return {
              room:
                element.clientWidth -
                parseFloat(style.paddingLeft) -
                parseFloat(style.paddingRight),
              field: field.getBoundingClientRect(),
              labelBottom: label.getBoundingClientRect().bottom,
              scroll: [element.scrollWidth, element.clientWidth],
            };
          });
          expect(Math.abs(found.field.width - found.room)).toBeLessThanOrEqual(
            0.5,
          );
          expect(found.field.top).toBeGreaterThanOrEqual(found.labelBottom);
          expect(found.scroll[0], "the dialog scrolls sideways").toBe(
            found.scroll[1],
          );
        });
    });
});

// @spec("SORT-25")
test.describe("SORT-25", () => {
  for (const host of CONTROL_HOSTS)
    test(`on the ${host.name} host: each sort button has its values`, async ({
      page,
    }) => {
      await host.open(page, "controls");
      await expectEach(
        page
          .getByRole("columnheader")
          .getByRole("button", { name: /^(Id|Name)$/ }),
        sortButton,
        2,
      );
    });
});

// @spec("PAGE-36")
test.describe("PAGE-36", () => {
  for (const host of CONTROL_HOSTS) {
    test(`on the ${host.name} host: the pager's nav, buttons, select and information line have their values`, async ({
      page,
      browserName,
    }) => {
      await host.open(page, "pager");
      const pager = page.getByRole("navigation", { name: "Pages" });
      // A line of its own: a flex box 12 px below the table (PAGE-42)
      await expectEach(
        pager,
        { ...nav, display: "flex", "margin-top": "12px" },
        1,
      );
      const edge = await systemColour(page, EDGE);
      // Page 2, page 3, next, last: no border but the current page's (PAGE-42); the step buttons that cannot act
      // (first, previous) are measured below
      await expectEach(
        pager.locator('button:not([aria-current]):not([aria-disabled="true"])'),
        control("block", "none", TRANSPARENT),
        4,
      );
      // The two step buttons that cannot act have the same box and appearance; their grey text is the next test's
      await expectEach(
        pager.locator('button[aria-disabled="true"]'),
        control("block", "none", TRANSPARENT),
        2,
        FILLED_FONT,
      );
      await expectEach(
        pager.locator('button[aria-current="page"]'),
        control("block", "none", edge, {
          "background-color": await systemColour(page, FILL),
          "font-weight": "400",
          color: await systemColour(page, "CanvasText"),
        }),
        1,
        FILLED_FONT,
      );
      // Every engine holds a select's line-height at normal, and WebKit on macOS its padding at 0 and its corners at
      // 5px, whatever a stylesheet says (MEASURED 2026-12-03; WebKit on Linux, CI's, keeps them); its font family, font
      // size and colour are the parent's
      await expectEach(
        pager.getByRole("combobox"),
        {
          ...control("inline-block", "auto", edge),
          ...(browserName === "webkit" && process.platform === "darwin"
            ? {
                ...sides("padding-*", ["0px"]),
                ...Object.fromEntries(
                  CORNERS.map((corner) => [`border-${corner}-radius`, "5px"]),
                ),
              }
            : {}),
          "line-height": "normal",
        },
        1,
        ["font-family", "font-size", "color"],
      );
      await expectEach(pager.getByText(/^Showing /), {}, 1);
    });
    test(`on the ${host.name} host: the aria-disabled step buttons have grey text, from the token when it is set, and no border`, async ({
      page,
    }) => {
      await host.open(page, "pager");
      const disabled = page
        .getByRole("navigation", { name: "Pages" })
        .locator('button[aria-disabled="true"]');
      // First and previous, at offset 0
      const grey = await systemColour(page, "GrayText");
      // Grey text and, as every pager button but the current page, no border (PAGE-42)
      const colours = (value: string): Values => ({
        color: value,
        ...sides("border-*-color", [TRANSPARENT]),
      });
      await expectEach(disabled, colours(grey), 2, []);
      await page.evaluate(() =>
        document.documentElement.style.setProperty(
          "--sdt-control-disabled",
          "rgb(10, 20, 30)",
        ),
      );
      await expectEach(disabled, colours("rgb(10, 20, 30)"), 2, []);
    });
  }
});

// @spec("THEME-16")
test.describe("THEME-16", () => {
  for (const host of CONTROL_HOSTS) {
    test(`on the ${host.name} host: Columns, the chooser, its boxes and buttons, the grips and the separators have their values`, async ({
      page,
    }) => {
      await host.open(page, "chooser");
      const columns = page.getByRole("button", {
        name: "Columns",
        exact: true,
      });
      await expectEach(
        columns,
        box("block", ["6px", "0px"], ["6px", "10px"], LINE, {
          appearance: "none",
        }),
        1,
        FILLED_FONT,
      );
      await expectEach(
        page.locator("[data-sdt-grip]"),
        box("inline-block", ["0px"], ["0px"], NONE),
        3,
        FILLED_FONT,
      );
      await expectEach(
        page.getByRole("separator"),
        box("block", ["0px", "-10px", "0px", "0px"], ["0px"], NONE),
        3,
        FILLED_FONT,
      );
      await openBy(columns);
      const dialog = page.getByRole("dialog", { name: "Columns" });
      await expect(dialog.getByRole("checkbox")).toHaveCount(3);
      // The entries' grips (COL-49), flex items, so blocks
      await expectEach(
        dialog.locator("[data-sdt-grip]"),
        box("block", ["0px"], ["0px"], NONE),
        3,
        FILLED_FONT,
      );
      await expectEach(
        dialog,
        box("block", ["0px"], ["12px"], LINE, { position: "fixed" }),
        1,
        FILLED_FONT,
      );
      // The boxes, which a host's reset gives no margin and its parent's font, have both on every host
      await expectEach(
        dialog.getByRole("checkbox"),
        box("block", ["0px"], ["0px"], NONE, { appearance: "auto" }),
        3,
        FILLED_FONT,
      );
      await expectEach(
        dialog.locator("label"),
        { display: "flex", "align-items": "center" },
        3,
        FILLED_FONT,
      );
      // Each label's text 0.5rem after its box, as in the filter dialog (THEME-52)
      await expect
        .poll(() => textAfterBox(dialog))
        .toEqual(["8.0", "8.0", "8.0"]);
      // Move earlier, Move later and More actions of each of the three entries, and with Name's line open (COL-41)
      // Move to start, Move to end, Narrower and Wider of Name's
      await pressMore(page, "Name");
      await expect(
        dialog.getByRole("button", { name: "Narrower Name", exact: true }),
        "could not check: Name's line did not open",
      ).toHaveCount(1);
      const buttons = dialog.getByRole("button");
      await expectEach(
        buttons,
        // THEME-10's region values and `appearance`, with the box COL-43 sets whole in place of the font row
        box("flex", ["0px"], ["0px"], LINE, {
          appearance: "none",
          "align-items": "center",
          "justify-content": "center",
          width: "24px",
          height: "24px",
        }),
        13,
        [],
      );
    });
    test(`on the ${host.name} host: the label of the chooser's aria-disabled box is grey, from the token when it is set`, async ({
      page,
    }) => {
      await host.open(page, "chooser");
      await openBy(page.getByRole("button", { name: "Columns", exact: true }));
      const dialog = page.getByRole("dialog", { name: "Columns" });
      // Name and Code hidden: Id's is the last shown column's box (COL-03)
      for (const name of ["Name", "Code"]) {
        await dialog.getByRole("checkbox", { name }).click();
        await expect(dialog.getByRole("checkbox", { name })).not.toBeChecked();
      }
      const locked = dialog.locator('label:has(> input[aria-disabled="true"])');
      await expect(locked, "could not check: no locked box").toHaveCount(1);
      const shown = dialog.locator(
        'label:has(> input:not([aria-disabled="true"]))',
      );
      await expectEach(
        locked,
        { color: await systemColour(page, "GrayText") },
        1,
        [],
      );
      // The other labels keep the dialog's text colour
      await expectEach(
        shown,
        { color: await systemColour(page, "CanvasText") },
        2,
        [],
      );
      await page.evaluate(() =>
        document.documentElement.style.setProperty(
          "--sdt-control-disabled",
          "rgb(10, 20, 30)",
        ),
      );
      await expectEach(locked, { color: "rgb(10, 20, 30)" }, 1, []);
    });
  }
});
