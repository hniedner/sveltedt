// The guide "Link the table with a second view" (#1803): its two pages, the table beside a plain list of the same 300
// records, with the rows in the browser (linked-local.html) and from the site's routes (linked-server.html)
import { expect, test, type Page, type Request } from "@playwright/test";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { axeClean, hoverSettled, settled } from "./reads.ts";

const table = (page: Page) => page.getByRole("table");
const rows = (page: Page) => table(page).locator("tbody").getByRole("row");
const rowBox = (page: Page, name: string) =>
  table(page).getByRole("checkbox", { name: `Select ${name}`, exact: true });
const list = (page: Page) =>
  page.getByRole("list", { name: "Second view", exact: true });
const entries = (page: Page) => list(page).getByRole("listitem");
const entry = (page: Page, name: string) =>
  entries(page).filter({
    has: page.getByRole("checkbox", { name, exact: true }),
  });
const entryBox = (page: Page, name: string) =>
  list(page).getByRole("checkbox", { name, exact: true });
const pagerLine = (page: Page) => page.locator(".sdt-pager");
const status = (page: Page, name: string) =>
  page.getByRole("status", { name, exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const follow = (page: Page) =>
  page.getByRole("checkbox", { name: "Follow the table's search and filters" });
const showAll = (page: Page) => page.getByRole("button", { name: /^Show all/ });
const search = async (page: Page, text: string): Promise<void> => {
  const field = page.getByRole("searchbox", { name: "Search", exact: true });
  await field.fill(text);
  await field.press("Enter");
};
// The records are named by kind and number; the first page of ten holds these, in the records' own order
const FIRST = ["river 001", "lake 008", "city 015", "river 022"] as const;

for (const path of ["/linked-local.html", "/linked-server.html"])
  test.describe(`${path}, selection and pointing`, () => {
    test.beforeEach(async ({ page }) => {
      await open(page, path);
      await expect(rows(page)).toHaveCount(10);
      await expect(entries(page)).toHaveCount(300);
    });

    test("a selection in either view shows in the other, on whichever page the row is, and turns no page", async ({
      page,
    }) => {
      await rowBox(page, FIRST[0]).check();
      await expect(entryBox(page, FIRST[0])).toBeChecked();
      // The eleventh record: on the table's second page
      await entryBox(page, "lake 071").check();
      await expect(rowBox(page, FIRST[0])).toBeVisible();
      await button(page, "Next page").click();
      await expect(rowBox(page, "lake 071")).toBeChecked();
      await entryBox(page, "lake 071").uncheck();
      await expect(rowBox(page, "lake 071")).not.toBeChecked();
      await expectNoPolicyBreak(page);
    });

    test("a range and the header's box select in both views; a selection in the second view starts the range anew", async ({
      page,
    }) => {
      await rowBox(page, FIRST[0]).check();
      await rowBox(page, FIRST[2]).click({ modifiers: ["Shift"] });
      for (const name of FIRST.slice(0, 3))
        await expect(entryBox(page, name)).toBeChecked();
      await button(page, "Select none").click();
      await rowBox(page, FIRST[3]).click({ modifiers: ["Shift"] });
      await expect(
        list(page).getByRole("checkbox", { checked: true }),
      ).toHaveCount(1);
      await table(page).getByRole("checkbox").first().check();
      await expect(
        list(page).getByRole("checkbox", { checked: true }),
      ).toHaveCount(9);
      // The tenth row is refused, by the table's box and by the second view's
      await expect(entryBox(page, "lake 050")).toBeDisabled();
    });

    test("selecting all in the second view leaves out the rows the table refuses", async ({
      page,
    }) => {
      await button(page, "Select all shown").click();
      await expect(rowBox(page, FIRST[0])).toBeChecked();
      await expect(
        list(page).getByRole("checkbox", { checked: true }),
      ).toHaveCount(294);
      await search(page, "050");
      await expect(rows(page)).toHaveCount(1);
      await expect(table(page).getByRole("checkbox").last()).not.toBeChecked();
    });

    test("a record pointed at in one view is marked in the other", async ({
      page,
    }) => {
      await table(page)
        .getByRole("cell", { name: FIRST[1], exact: true })
        .hover();
      await expect(entry(page, FIRST[1])).toHaveClass(/pointed/);
      await entry(page, FIRST[2]).hover();
      await expect(entry(page, FIRST[1])).not.toHaveClass(/pointed/);
      await expect(rows(page).nth(2)).toHaveClass(/sdt-pointed/);
      await hoverSettled(page, page.locator("h1"));
      await expect(table(page).locator(".sdt-pointed")).toHaveCount(0);
    });

    test("more matches than the soft cap narrow nothing until all are asked for, for that search alone", async ({
      page,
    }) => {
      await search(page, "1");
      await follow(page).check();
      await expect(status(page, "Second view")).toContainText(
        path === "/linked-local.html"
          ? "138 records of all kinds match"
          : "138 records match",
      );
      await expect(entries(page)).toHaveCount(300);
      await expect(showAll(page)).toHaveText(
        path === "/linked-local.html" ? "Show all matches" : "Show all 138",
      );
      await showAll(page).click();
      await expect(entries(page)).toHaveCount(138);
      await expect(follow(page)).toBeFocused();
      await expect(status(page, "Second view")).toHaveText("");
      await search(page, "2");
      await expect(entries(page)).toHaveCount(300);
      await expect(showAll(page)).toBeVisible();
    });

    test("no serious axe violation", async ({ page }, testInfo) => {
      await axeClean(page, testInfo);
    });
  });

test.describe("/linked-local.html, restriction", () => {
  const rowsSelect = (page: Page) =>
    page.getByRole("combobox", { name: "Rows", exact: true });
  const kind = (page: Page) =>
    page.getByRole("combobox", { name: "Kind", exact: true });
  test.beforeEach(async ({ page }) => {
    await open(page, "/linked-local.html");
    await expect(rows(page)).toHaveCount(10);
  });

  test("both directions at once widen again when the table's search is cleared", async ({
    page,
  }) => {
    await search(page, "city 01");
    await expect(pagerLine(page)).toContainText("of 4 rows");
    await follow(page).check();
    await expect(entries(page)).toHaveCount(4);
    await rowsSelect(page).selectOption("view");
    await expect(pagerLine(page)).toContainText("of 4 rows");
    await kind(page).selectOption("city");
    await expect(status(page, "Rows")).toHaveText("Only 100 of 300 records.");
    await search(page, "");
    await expect(pagerLine(page)).toContainText("of 100 rows");
    await expect(entries(page)).toHaveCount(100);
    await kind(page).selectOption("");
    await expect(pagerLine(page)).toContainText("of 300 rows");
  });

  test("the selected rows alone, announced by the page; none selected says so", async ({
    page,
  }) => {
    await rowsSelect(page).selectOption("selected");
    await expect(table(page)).toContainText("No record to show");
    await entryBox(page, "lake 071").check();
    await expect(rows(page)).toHaveCount(1);
    await expect(status(page, "Rows")).toHaveText("Only 1 of 300 records.");
    await rowsSelect(page).selectOption("all");
    await expect(pagerLine(page)).toContainText("of 300 rows");
  });

  test("an entry taken away under the resting pointer is no longer marked in the table", async ({
    page,
  }) => {
    await search(page, "002");
    await follow(page).check();
    await expect(entries(page)).toHaveCount(1);
    await entry(page, "lake 002").hover();
    await expect(rows(page)).toHaveClass(/sdt-pointed/);
    await kind(page).selectOption("city");
    await expect(entries(page)).toHaveCount(0);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).not.toHaveClass(/sdt-pointed/);
  });

  test("a row's button finds its record in the second view, and says when it is not there", async ({
    page,
  }) => {
    await button(page, `Find ${FIRST[3]}`).click();
    await expect(entry(page, FIRST[3])).toBeFocused();
    await kind(page).selectOption("city");
    await button(page, `Find ${FIRST[3]}`).click();
    await expect(status(page, "Second view")).toContainText(
      "does not show this record",
    );
  });

  test("a record is brought into view in the table's own order, and one its rows do not hold is said", async ({
    page,
  }) => {
    await button(page, "Name").click();
    await button(page, "Show lake 200 in the table").click();
    await expect(rowBox(page, "lake 200")).toBeVisible();
    await rowsSelect(page).selectOption("selected");
    await button(page, "Show lake 200 in the table").click();
    await expect(status(page, "Second view")).toContainText("do not hold");
  });
});

test.describe("/linked-server.html, restriction", () => {
  // The posted bodies of a route, in order, from now on
  const posted = (page: Page, path: string) => {
    const bodies: Record<string, unknown>[] = [];
    page.on("request", (request: Request) => {
      if (request.url().endsWith(path))
        bodies.push(request.postDataJSON() as Record<string, unknown>);
    });
    return bodies;
  };
  const TABLE = "/api/linked/table";
  const MATCHES = "/api/linked/matches";
  test.beforeEach(async ({ page }) => {
    await open(page, "/linked-server.html");
    await expect(rows(page)).toHaveCount(10);
  });

  test("a server whose ids are numbers: a box ticked in the table shows it, there and in the second view", async ({
    page,
  }) => {
    await page.route(`**${TABLE}`, async (route) => {
      const answer = await route.fetch();
      const body = (await answer.json()) as { data: { id: string }[] };
      const data = body.data.map((row) => ({ ...row, id: Number(row.id) }));
      await route.fulfill({ json: { ...body, data } });
    });
    await button(page, "Next page").click();
    await expect(pagerLine(page)).toContainText("Showing 11 to 20");
    // The line follows the press, the rows the answer
    await expect(rowBox(page, FIRST[0])).toHaveCount(0);
    const box = rows(page).first().getByRole("checkbox");
    const name = (await box.getAttribute("aria-label")) ?? "";
    await box.click();
    await expect(box).toBeChecked();
    await expect(entryBox(page, name.replace("Select ", ""))).toBeChecked();
  });

  test("a restriction is one request, for the first page, with the selected ids; all rows sends none", async ({
    page,
  }) => {
    await button(page, "Next page").click();
    await entryBox(page, FIRST[0]).check();
    await entryBox(page, FIRST[3]).check();
    const bodies = posted(page, TABLE);
    await button(page, "Only the selected").click();
    await expect(rows(page)).toHaveCount(2);
    await expect(pagerLine(page)).toContainText("300");
    await button(page, "All rows").click();
    await expect(rows(page)).toHaveCount(10);
    expect(bodies.map(({ start, nodes }) => ({ start, nodes }))).toEqual([
      { start: 0, nodes: ["1", "22"] },
      { start: 0, nodes: undefined },
    ]);
  });

  test("more ids than the route takes restrict nothing and send nothing, and the page says so", async ({
    page,
  }) => {
    await button(page, "Select all shown").click();
    const bodies = posted(page, TABLE);
    await button(page, "Only the selected").click();
    await expect(status(page, "Rows")).toContainText(
      "Not changed: 294 records were selected",
    );
    await button(page, "Next page").click();
    await expect(pagerLine(page)).toContainText("11 to 20");
    expect(bodies.map(({ nodes }) => nodes)).toEqual([undefined]);
  });

  test("both directions at once widen again when the table's search is cleared; a page and a sort ask for no matches", async ({
    page,
  }) => {
    const bodies = posted(page, MATCHES);
    await search(page, "city 0");
    await follow(page).check();
    await expect(entries(page)).toHaveCount(46);
    await button(page, "Next page").click();
    await button(page, "Name").click();
    await expect(rowBox(page, "city 003")).toBeVisible();
    await entryBox(page, "city 015").check();
    await button(page, "Only the selected").click();
    await expect(rows(page)).toHaveCount(1);
    // The table's restriction does not reach the matches
    await expect(entries(page)).toHaveCount(46);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).not.toHaveProperty("nodes");
    await search(page, "");
    await expect(entries(page)).toHaveCount(300);
    await expect(status(page, "Second view")).toHaveText("");
    await button(page, "All rows").click();
    await expect(pagerLine(page)).toContainText("of 300 rows");
    expect(bodies).toHaveLength(2);
  });

  test("Cancel returns to the restriction of the rows on screen", async ({
    page,
  }) => {
    await page.clock.install();
    await entryBox(page, FIRST[0]).check();
    let held = 0;
    // The restricted request is never answered
    await page.route(`**${TABLE}`, async (route) => {
      const { nodes } = route.request().postDataJSON() as { nodes?: string[] };
      if (nodes === undefined) await route.continue();
      else held += 1;
    });
    await button(page, "Only the selected").click();
    await expect.poll(() => held).toBe(1);
    await page.clock.runFor(7000);
    await button(page, "Cancel").click();
    await expect(status(page, "Rows")).toHaveText("All records.");
    // The next request carries the restriction the rows on screen have: none
    await button(page, "Next page").click();
    await expect(pagerLine(page)).toContainText("11 to 20");
    expect(held).toBe(1);
  });

  test("Cancel while the last page of a restriction is asked for returns to the rows on screen, unrestricted", async ({
    page,
  }) => {
    await page.clock.install();
    for (const name of FIRST.slice(0, 2)) await entryBox(page, name).check();
    const starts: number[] = [];
    // The restricted first page is never answered, nor is the last page the helper asks for after an empty one
    await page.route(`**${TABLE}`, async (route) => {
      const { nodes, start } = route.request().postDataJSON() as {
        nodes?: string[];
        start: number;
      };
      if (nodes !== undefined) starts.push(start);
      if (nodes === undefined || start > 0) await route.continue();
    });
    await button(page, "Only the selected").click();
    await expect.poll(() => starts).toEqual([0]);
    await button(page, "Next page").click();
    await expect.poll(() => starts).toEqual([0, 10, 0]);
    await page.clock.runFor(7000);
    await button(page, "Cancel").click();
    await expect(pagerLine(page)).toContainText("of 300 rows");
    await expect(status(page, "Rows")).toHaveText("All records.");
  });

  test("a server that ignores the ids shows the failed table, never unrestricted rows", async ({
    page,
  }) => {
    await page.route(`**${TABLE}`, async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      delete body.nodes;
      await route.continue({ postData: JSON.stringify(body) });
    });
    await entryBox(page, FIRST[0]).check();
    await button(page, "Only the selected").click();
    await expect(button(page, "Try again")).toBeVisible();
  });

  test("a search whose matches fail after Show all keeps the view as it was and offers nothing", async ({
    page,
  }) => {
    await search(page, "1");
    await follow(page).check();
    await button(page, "Show all 138").click();
    await expect(entries(page)).toHaveCount(138);
    await page.route(`**${MATCHES}`, (route) => route.fulfill({ status: 500 }));
    await search(page, "city 01");
    await expect(status(page, "Second view")).toContainText(
      "could not be read",
    );
    await expect(entries(page)).toHaveCount(138);
    await expect(page.getByRole("button", { name: /^Show all/ })).toHaveCount(
      0,
    );
  });

  test("when all the matches asked for cannot be read, the page says so and offers them again", async ({
    page,
  }) => {
    await search(page, "1");
    await follow(page).check();
    await page.route("**/api/linked/matches/all", (route) =>
      route.fulfill({ status: 500 }),
    );
    // The smaller route is asked once more after the failure, and its answer must not wipe the message
    const again = page.waitForResponse("**/api/linked/matches");
    await showAll(page).click();
    await (await again).finished();
    await settled(page);
    await expect(status(page, "Second view")).toContainText(
      "138 records match, too many to show unasked: this view is not narrowed. Reading all of them failed.",
    );
    await page.unroute("**/api/linked/matches/all");
    await showAll(page).click();
    await expect(entries(page)).toHaveCount(138);
    await expect(status(page, "Second view")).toHaveText("");
  });

  test("an error the server reports without rows reaches onerror with its code", async ({
    page,
  }) => {
    await page.route(`**${TABLE}`, (route) =>
      route.fulfill({ json: { error: "no", errorCode: "signed-out" } }),
    );
    const told = page.waitForEvent("console", {
      predicate: (message) => message.type() === "error",
    });
    await button(page, "Next page").click();
    await expect(button(page, "Try again")).toBeVisible();
    const code = await (
      await told
    )
      .args()[0]
      .evaluate((error) => (error as { code?: unknown }).code);
    expect(code).toBe("signed-out");
  });

  test("following again never shows the matches of an earlier search", async ({
    page,
  }) => {
    await search(page, "city 01");
    await follow(page).check();
    await expect(entries(page)).toHaveCount(4);
    await follow(page).uncheck();
    await page.route(`**${MATCHES}`, (route) => route.fulfill({ status: 500 }));
    await search(page, "lake 02");
    await follow(page).check();
    await expect(status(page, "Second view")).toContainText(
      "could not be read",
    );
    await expect(entries(page)).toHaveCount(300);
    await follow(page).uncheck();
    await expect(status(page, "Second view")).toHaveText("");
  });

  test("ids a server answers as numbers match the records by their text", async ({
    page,
  }) => {
    await page.route("**/api/linked/matches", (route) =>
      route.fulfill({
        json: { nodes: [1, 8], matched: 2, total: 300, error: null },
      }),
    );
    await follow(page).check();
    await expect(entries(page)).toHaveCount(2);
  });

  test("above the second route's maximum the page names the count and offers no more; with nothing filtered it says nothing", async ({
    page,
  }) => {
    await follow(page).check();
    // Every city and river holds an "i": 200 names, more than the second route's 150
    await search(page, "i");
    await button(page, "Show all 200").click();
    await expect(status(page, "Second view")).toContainText(
      "200 records match, too many to show:",
    );
    await expect(page.getByRole("button", { name: /^Show all/ })).toHaveCount(
      0,
    );
    await search(page, "");
    await expect(status(page, "Second view")).toHaveText("");
    await expect(entries(page)).toHaveCount(300);
  });

  test("matches that cannot be read leave the second view as it was, and the page says so", async ({
    page,
  }) => {
    await search(page, "city 01");
    await follow(page).check();
    await expect(entries(page)).toHaveCount(4);
    await page.route(`**${MATCHES}`, (route) => route.fulfill({ status: 500 }));
    await search(page, "lake 02");
    await expect(status(page, "Second view")).toContainText(
      "could not be read",
    );
    await expect(entries(page)).toHaveCount(4);
  });
});
