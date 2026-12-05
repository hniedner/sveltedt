import { expect, test } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { release } from "node:os";

// The plain page's table under forced colours. The page sets no colours of its own, so a probe after the table gets
// an author colour and background through the CSSOM (allowed by the site's policy): forced colours replace them with
// the theme's, which the computed style shows. What the page reports, with what ran, goes to media.json and the page to
// page.png in the job's artifact, because the run log expires; both are written before any assertion.
//
// Expectations by project kind: emulated, forced colours active; system, what the workflow's phase says in
// EXPECT_FORCED_COLORS (none before the theme step, active after it), and under the theme the probe in the colours
// set-contrast-theme.ps1 read from Windows; default, recorded only.
test("the plain page under forced colours", async ({
  page,
  browser,
}, testInfo) => {
  const kind = testInfo.project.metadata.kind as
    "system" | "emulated" | "default";
  const phase = process.env.EXPECT_FORCED_COLORS;
  if (kind === "system" && phase !== "active" && phase !== "none") {
    throw new Error(
      'EXPECT_FORCED_COLORS must be "active" or "none" for a system project',
    );
  }
  const theme =
    kind !== "emulated" && phase === "active"
      ? (JSON.parse(await readFile("theme-colors.json", "utf8")) as {
          window: string;
          windowText: string;
        })
      : undefined;

  await page.goto("/table-plain.html");
  await page.getByRole("table", { name: "Orders" }).waitFor();
  const media = await page.evaluate(() => {
    const probe = document.createElement("p");
    probe.textContent = "Probe: author colour green on red";
    probe.style.color = "rgb(0, 128, 0)";
    probe.style.backgroundColor = "rgb(255, 0, 0)";
    document.body.append(probe);
    const style = getComputedStyle(probe);
    return {
      forcedColors: matchMedia("(forced-colors: active)").matches,
      prefersContrastMore: matchMedia("(prefers-contrast: more)").matches,
      prefersDark: matchMedia("(prefers-color-scheme: dark)").matches,
      probe: { color: style.color, background: style.backgroundColor },
      body: { color: getComputedStyle(document.body).color },
    };
  });
  const record = {
    project: testInfo.project.name,
    kind,
    phase: kind === "emulated" ? "emulated" : phase,
    theme,
    browser: browser.version(),
    windows: release(),
    image: `${process.env.ImageOS ?? "?"} ${process.env.ImageVersion ?? "?"}`,
    media,
  };
  console.log(JSON.stringify(record));
  await writeFile(
    testInfo.outputPath("media.json"),
    JSON.stringify(record, undefined, 2),
  );
  await page.screenshot({
    path: testInfo.outputPath("page.png"),
    fullPage: true,
  });

  if (kind === "default") return;
  expect
    .soft(media.forcedColors, "forced-colors: active")
    .toBe(kind === "emulated" || phase === "active");
  if (kind === "system" && theme) {
    expect.soft(media.probe.color, "probe colour").toBe(theme.windowText);
    expect.soft(media.probe.background, "probe background").toBe(theme.window);
  }
});
