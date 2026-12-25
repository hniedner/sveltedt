// The styling guide's rule that gives a control of the application the table's focus ring, read from the page as printed
// (the other blocks without a file of their own: site/docs-examples.test.ts)
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const rule =
  /```css\n(\.my-cell-action:focus-visible \{[\s\S]*?\n\})\n```/.exec(
    readFileSync(new URL("../../docs/styling.md", import.meta.url), "utf8"),
  )?.[1] ?? "";

for (const [tokens, colour] of [
  ["light", "rgb(29, 78, 216)"],
  ["dark", "rgb(147, 197, 253)"],
  ["none", "rgb(0, 0, 0)"],
] as const)
  test(`a link with the guide's class gets the table's own focus ring, the ${tokens} set`, async ({
    page,
  }) => {
    // The site's stylesheet with the guide's rule after it
    await page.route("**/*.css", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: `${await response.text()}\n${rule}`,
      });
    });
    await page.goto(`/table.html?tokens=${tokens}`);
    const link = page.getByRole("link", { name: "After the table" });
    await link.evaluate((element) => element.classList.add("my-cell-action"));
    await link.focus();
    // The ring THEME-70 holds the table's own controls to (focus-ring.spec.ts)
    await expect(link).toHaveCSS("outline-style", "solid");
    await expect(link).toHaveCSS("outline-width", "2px");
    await expect(link).toHaveCSS("outline-offset", "1px");
    await expect(link).toHaveCSS("outline-color", colour);
  });
