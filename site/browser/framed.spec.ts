// A table that the page's script mounts into an iframe's document (site/sticky.html?framed): it goes by the frame's
// window and focus, not by the page's around it, which is larger here.
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./reads.ts";

const open = async (page: Page, size: string, query: string) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.goto(`/sticky.html?framed=${size}&${query}`);
  const frame = page.frameLocator("iframe");
  await expect(frame.locator("tr.sdt-row").first()).toBeVisible();
  await settled(page);
  return frame;
};

for (const [size, stuck] of [
  ["900x600", 1],
  ["900x110", 0],
] as const)
  test(`stickyHeader in a frame of ${size}: the header ${stuck ? "sticks" : "lets go"}`, async ({
    page,
  }) => {
    const frame = await open(page, size, "stickyHeader&rows=30");
    await expect(frame.locator(".sdt-stuck")).toHaveCount(stuck);
  });

for (const [size, sticks] of [
  ["1000x600", true],
  ["150x600", false],
] as const)
  test(`two sticky columns in a frame of ${size}: they ${sticks ? "stick" : "let go, as they would cover the others"}`, async ({
    page,
  }) => {
    const frame = await open(
      page,
      size,
      "stickyHeader&stickyCols=name,code&cols=8&rows=30",
    );
    const code = frame.locator("tr.sdt-row").first().locator("td").nth(1);
    await expect
      .poll(() =>
        code.evaluate(
          (cell: HTMLElement) => cell.style.insetInlineStart !== "",
        ),
      )
      .toBe(sticks);
  });

test("a column dragged to the edge of the frame scrolls the frame's window, not the page's", async ({
  page,
}) => {
  const frame = await open(
    page,
    "500x500",
    "stickyHeader&cols=12&rows=30&order",
  );
  const grip = frame.locator("th .sdt-grip").first();
  const from = await grip.boundingBox();
  const box = await page.locator("iframe").boundingBox();
  if (!from || !box) throw new Error("no grip or no frame");
  const y = from.y + from.height / 2;
  await page.mouse.move(from.x + from.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, y, { steps: 3 });
  await page.mouse.move(box.x + 480, y, { steps: 3 });
  // The page around it can scroll too
  await page.evaluate(() => {
    document.body.style.minWidth = "3000px";
  });
  const inner = () =>
    frame
      .locator("html")
      .evaluate((root) => root.ownerDocument.defaultView?.scrollX);
  await expect.poll(inner).toBeGreaterThan(100);
  await expect(page.evaluate(() => scrollX)).resolves.toBe(0);
  await page.mouse.up();
});

test('"Delete" pressed in the frame, then a field of the page around it: the field keeps focus as the row goes', async ({
  page,
}) => {
  const frame = await open(page, "900x600", "act&rows=20");
  const button = frame.getByRole("button", { name: "Delete Row 005" });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toBeDisabled();
  const field = page.getByLabel("Outside");
  await field.focus();
  await expect(button).toHaveCount(0);
  await settled(page);
  await page.keyboard.type("typed");
  await expect(field).toHaveValue("typed");
  await expect(field).toBeFocused();
});

test("a link in the frame, then a field of the page around it: the field keeps focus as the link's row goes", async ({
  page,
}) => {
  const frame = await open(page, "900x600", "act&rows=20&slow");
  // Its row goes 800 ms after the press on its own "Delete", which a mouse does without the keyboard
  await frame.getByRole("button", { name: "Delete Row 005" }).click();
  await frame.getByRole("link", { name: "Go Row 005" }).focus();
  const field = page.getByLabel("Outside");
  await field.focus();
  await expect(frame.getByRole("link", { name: "Go Row 005" })).toHaveCount(0);
  await settled(page);
  await page.keyboard.type("typed");
  await expect(field).toHaveValue("typed");
});
