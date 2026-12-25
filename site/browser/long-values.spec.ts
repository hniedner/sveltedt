// One value of the data and its place in the table: marks piled on a letter never paint over the rows around, and the
// styles the cells guide names keep a long text from pushing the other columns out of reach. Against /sticky.html (row 1's name set through its handle) and
// /filter-dialog.html
import { expect, test, type Locator, type Page } from "@playwright/test";
import { headerOf, set } from "./columns-page.ts";
import { open } from "./csp.ts";
import { alike } from "./forced-checks.ts";
import { openBy, settled } from "./reads.ts";

const widthOf = (target: Locator): Promise<number> =>
  target.evaluate((element) => element.getBoundingClientRect().width);
const nameCell = (page: Page, row: number): Locator =>
  page.locator('tbody [data-sdt-column="name"]').nth(row);

for (const [name, value] of [
  ["no-break spaces", "\u00a0".repeat(3000)],
  ["letters", "W".repeat(3000)],
  ["one ligature 30,000 times", "\ufdfd".repeat(30000)],
] as const)
  for (const query of ["", "&stickyHeader", "&rtl"])
    test(`${name} without a break leave the other columns in sight, with the class the guide names (${query || "the region scrolls"})`, async ({
      page,
    }) => {
      await open(page, `/sticky.html?breaks${query}`);
      await expect(nameCell(page, 0)).toHaveText("Row 001");
      await set(page, { firstName: value });
      await expect.poll(() => nameCell(page, 0).textContent()).toContain(value);
      await settled(page);
      // The Date cells hold links with the same text, the application's own
      for (const label of ["Name", "Code"])
        await expect(headerOf(page, label)).toBeInViewport({ ratio: 0.99 });
      await expect
        .poll(() => widthOf(headerOf(page, "Code")))
        .toBeGreaterThan(40);
    });

test("a cell of ordinary text cuts nothing an application draws outside it", async ({
  page,
}) => {
  await open(page, "/sticky.html");
  await expect(nameCell(page, 0)).toHaveText("Row 001");
  await expect(nameCell(page, 0)).toHaveCSS("overflow", "visible");
});

// The Date cells are links of the application's own
test("the guide's styles keep a long text of a snippet to its column too", async ({
  page,
}) => {
  await open(page, "/sticky.html?breaks&longLinks");
  const text = "W".repeat(3000);
  await set(page, { firstName: text });
  await expect.poll(() => nameCell(page, 0).textContent()).toContain(text);
  await settled(page);
  for (const label of ["Name", "Code", "Date"])
    await expect(headerOf(page, label)).toBeInViewport({ ratio: 0.99 });
});

test("in a table with no room to spare that column stays readable", async ({
  page,
}) => {
  await open(page, "/sticky.html?breaks&cols=30");
  await set(page, { firstName: "W".repeat(300) });
  await expect(nameCell(page, 0)).toHaveText("W".repeat(300));
  await settled(page);
  await expect
    .poll(() => widthOf(headerOf(page, "Name")))
    .toBeGreaterThanOrEqual(160);
  await expect.poll(() => widthOf(headerOf(page, "Name"))).toBeLessThan(200);
});

const PILE = `M${"\u033d\u0347".repeat(15)}`.repeat(8);
// The element's edge towards the piled marks, 100 px wide and 10 high, as painted now
async function shotOf(
  page: Page,
  target: Locator,
  above = false,
): Promise<Buffer> {
  const box = await target.boundingBox();
  if (!box) throw new Error("could not check: no box");
  return page.screenshot({
    clip: {
      x: box.x,
      y: Math.floor(above ? box.y + box.height - 11 : box.y + 1),
      width: 100,
      height: 10,
    },
    animations: "disabled",
  });
}

for (const query of ["?widths", "?widths&stickyHeader"])
  test(`marks piled on a letter paint over no other cell (${query})`, async ({
    page,
  }) => {
    await open(page, `/sticky.html${query}`);
    await set(page, { firstName: "MMMMMMMM" });
    await expect(nameCell(page, 0)).toHaveText("MMMMMMMM");
    const both = async () => [
      await shotOf(page, headerOf(page, "Name"), true),
      await shotOf(page, nameCell(page, 1)),
    ];
    const plain = await both();
    await set(page, { firstName: PILE });
    await expect.poll(() => nameCell(page, 0).textContent()).toContain(PILE);
    await settled(page);
    await expect
      .poll(async () =>
        (await both()).map((shot, index) => alike(plain[index], shot)),
      )
      .toEqual([true, true]);
  });

test("marks piled on an option's label paint over no other option", async ({
  page,
}) => {
  await open(page, "/filter-dialog.html");
  await openBy(
    page.getByRole("button", { name: "Filter Status", exact: true }),
  );
  const options = page.locator(".sdt-dialog:popover-open .sdt-option");
  const write = (text: string) =>
    options.first().evaluate((label, to) => {
      (label.lastChild as Text).data = to;
    }, text);
  await write("MMMMMMMM");
  const plain = await shotOf(page, options.nth(1));
  await write(PILE);
  await settled(page);
  await expect
    .poll(async () => alike(plain, await shotOf(page, options.nth(1))))
    .toBe(true);
});
