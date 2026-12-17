// The "New in this release" page (spec/site.md, section 10, NEW-03), in each engine of playwright.config.ts: no policy
// violation and no axe violation, and every link of the release list opens a view that shows its text.
import { expect, test } from "@playwright/test";
import { release } from "../src/release.ts";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { axeClean } from "./reads.ts";

// @spec("NEW-03")
test("NEW-03: the new page raises no policy or axe violation", async ({
  page,
}, testInfo) => {
  await open(page, "/new.html");
  await expect(
    page.getByRole("heading", { level: 1, name: "New in this release" }),
  ).toBeVisible();
  await expectNoPolicyBreak(page);
  const results = await axeClean(page, testInfo, undefined, "main");
  expect(results.violations.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
});

// @spec("NEW-03")
test("NEW-03: each link of the new page opens a view that shows its text", async ({
  page,
}) => {
  await open(page, "/new.html");
  for (const feature of release.features)
    for (const view of feature.views) {
      await page
        .getByRole("main")
        .getByRole("link", { name: view.label, exact: true })
        .click();
      await expect(page, `${feature.name}: ${view.label}`).toHaveURL(view.href);
      await expect(
        page
          .getByText(view.shows, { exact: true })
          .or(page.getByLabel(view.shows, { exact: true }))
          .filter({ visible: true })
          .first(),
        `${feature.name}: ${view.label} shows "${view.shows}"`,
      ).toBeVisible();
      await page.goBack();
    }
});
