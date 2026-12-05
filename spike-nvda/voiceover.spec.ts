import {
  voiceOverTest as test,
  type VoiceOverPlaywright,
} from "@guidepup/playwright";
import { expect, type Browser, type TestInfo } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { release } from "node:os";

// Every phrase VoiceOver speaks during an action ("initial" would keep only the first poll, which can be empty), with
// its usage hints off: a hint comes 1 s after the speech and may or may not fall inside the capture, so with hints on
// the same run could log different text
test.use({
  voiceOverStartOptions: {
    capture: true,
    settings: { SCRShouldOutputVOInstructions: false },
  },
});

// What VoiceOver said, one entry per action, and the item its cursor was on, with what ran: kept as a file of the
// job's artifact, because the run log expires. Written whether the test passed or not.
async function keepLog(
  voiceOver: VoiceOverPlaywright,
  browser: Browser,
  testInfo: TestInfo,
): Promise<void> {
  const record = {
    test: testInfo.title,
    project: testInfo.project.name,
    voiceOver: voiceOver.version,
    browser: browser.version(),
    darwin: release(),
    image: `${process.env.ImageOS ?? "?"} ${process.env.ImageVersion ?? "?"}`,
    spoken: await voiceOver.spokenPhraseLog(),
    items: await voiceOver.itemTextLog(),
  };
  console.log(JSON.stringify(record, undefined, 2));
  await writeFile(
    testInfo.outputPath("spoken.json"),
    JSON.stringify(record, undefined, 2),
  );
}

// #429: the plain page's table ("Orders", columns Name, Column 02, Column 03; 26 rows; first data row Beta), reached
// with VoiceOver's table commands. Only the size proves VoiceOver is on the table: "Orders" and "table" also match the
// region around it, labelled "Orders table". Soft, so one run reports every missing phrase.
test("VoiceOver reads the table", async ({
  page,
  voiceOver,
  browser,
}, testInfo) => {
  try {
    await page.goto("/table-plain.html");
    await page.getByRole("table", { name: "Orders" }).waitFor();
    await voiceOver.navigateToWebContent();

    await voiceOver.perform(voiceOver.keyboardCommands.findNextTable);
    const onTable = await voiceOver.lastSpokenPhrase();
    expect.soft(onTable, "rows").toMatch(/\b26 rows\b/i);
    expect.soft(onTable, "columns").toMatch(/\b3 columns\b/i);

    await voiceOver.perform(voiceOver.keyboardCommands.interactWithItem);
    const inTable = await voiceOver.lastSpokenPhrase();
    expect.soft(inTable, "column header").toContain("Name");

    await voiceOver.perform(voiceOver.keyboardCommands.moveDown);
    const onRow = await voiceOver.lastSpokenPhrase();
    expect.soft(onRow, "cell").toContain("Beta");
  } finally {
    await keepLog(voiceOver, browser, testInfo);
  }
});
