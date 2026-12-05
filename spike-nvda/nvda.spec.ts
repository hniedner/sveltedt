import { NVDAKeyCodeCommands } from "@guidepup/guidepup";
import { nvdaTest as test, type NVDAPlaywright } from "@guidepup/playwright";
import {
  expect,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { release } from "node:os";

// Every phrase NVDA speaks during an action, usage hints included, until 1 s of silence: "initial" would keep only the
// first speech message of an action
test.use({ nvdaStartOptions: { capture: true } });

// What NVDA said in this test, one entry per action, with what ran: kept as a file of the job's artifact, because the
// run log expires. Written whether the test passed or not.
async function keepLog(
  nvda: NVDAPlaywright,
  browser: Browser,
  testInfo: TestInfo,
): Promise<void> {
  const record = {
    test: testInfo.title,
    project: testInfo.project.name,
    nvda: nvda.version,
    browser: browser.version(),
    windows: release(),
    image: `${process.env.ImageOS ?? "?"} ${process.env.ImageVersion ?? "?"}`,
    spoken: await nvda.spokenPhraseLog(),
  };
  console.log(JSON.stringify(record, undefined, 2));
  await writeFile(
    testInfo.outputPath("spoken.json"),
    JSON.stringify(record, undefined, 2),
  );
}

// Guidepup finds the browser window by the page's title at the start of the window title NVDA reads, or by an
// application name it takes from Playwright's browserName: "chromium" for both channels, so "Google Chrome For
// Testing". NVDA reads the site's "SvelteDT: ..." as "Svelte DT: ...", so with Chrome and Edge neither matched (#430,
// run 1). A one-word title that NVDA reads as written lets the title match work. Nothing the test asserts reads it.
async function enterWebContent(
  page: Page,
  nvda: NVDAPlaywright,
): Promise<void> {
  await page.evaluate(() => {
    document.title = "Orders";
  });
  await nvda.navigateToWebContent();
}

// Scope 5: the plain page's table ("Orders", columns Name, Column 02, Column 03; first row Beta), reached with NVDA's
// table navigation. A bare "table" proves nothing (the region is labelled "Orders table", and NVDA says "no next
// table"), so the role is NVDA's table phrase with its size; Guidepup joins NVDA's speech parts with ", ". T stops on
// the caption (run 1), so one Down arrow enters the first row before the row command. Soft, so one run reports every
// missing phrase.
test("NVDA reads the table", async ({ page, nvda, browser }, testInfo) => {
  try {
    await page.goto("/table-plain.html");
    await page.getByRole("table", { name: "Orders" }).waitFor();
    await enterWebContent(page, nvda);

    await nvda.perform(NVDAKeyCodeCommands.moveToNextTable);
    const onTable = await nvda.lastSpokenPhrase();
    expect
      .soft(onTable, "role and size")
      .toMatch(/table, with \d+ rows and \d+ columns/i);
    expect.soft(onTable, "name").toContain("Orders");

    await nvda.next();
    const onHeader = await nvda.lastSpokenPhrase();
    expect.soft(onHeader, "position").toMatch(/row 1\b/i);
    expect.soft(onHeader, "column header").toContain("Name");

    await nvda.perform(NVDAKeyCodeCommands.moveToNextRow);
    const onRow = await nvda.lastSpokenPhrase();
    expect.soft(onRow, "position").toMatch(/row 2\b/i);
    expect.soft(onRow, "cell").toContain("Beta");
  } finally {
    await keepLog(nvda, browser, testInfo);
  }
});

// Scope 7: the live row count (A11Y-05) after a search's result arrives. The list page has no search, so the
// filter-dialog page's search field and its hook set the result. NVDA drops live events of a window that is not in
// the foreground, so the browser is brought forward first; speech outside an action is never logged, so the change
// happens inside one, which waits past Guidepup's 1 s silence cut-off.
test("NVDA announces the live count", async ({
  page,
  nvda,
  browser,
}, testInfo) => {
  try {
    await page.goto("/filter-dialog.html?search");
    const field = page.getByRole("searchbox", { name: "Search", exact: true });
    await field.waitFor();
    await enterWebContent(page, nvda);
    await field.focus();

    const { spokenPhrase } = await nvda.capture(async () => {
      await page.evaluate(
        (next) =>
          (
            window as unknown as { __table: { set(next: object): void } }
          ).__table.set(next),
        { search: "Item 1", count: 1 },
      );
      await page.waitForTimeout(2000);
    });
    expect.soft(spokenPhrase, "live count").toContain("1 row displayed");
  } finally {
    await keepLog(nvda, browser, testInfo);
  }
});
