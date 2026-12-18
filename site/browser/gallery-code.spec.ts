// The gallery's highlighted source and "Copy" (GAL-24 to GAL-26) against the site's own
// server, in each engine of playwright.config.ts; the forced-colours row in Chromium alone (A11Y-11's stated limits).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { contrast } from "./colours.ts";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { readOnce } from "./exempt.ts";
import { expectForcedColours } from "./forced.ts";
import { luminance } from "./gallery-look.ts";
import { settled } from "./reads.ts";

const STAFF = "/gallery/staff.html";
const CODE = ["Component", "Server handler"] as const;
// The staff page's "Request" and "Response" are coloured in the browser, once the first answer is in
const EXCHANGE = ["Request", "Response"] as const;
// Each example page and its highlighted tabs
const PAGES = [
  [STAFF, [...CODE, ...EXCHANGE]],
  ...["plain", "tailwind", "shadcn", "daisyui", "bootstrap"].map(
    (name) => [`/gallery/${name}.html`, ["Stylesheet", ...CODE]] as const,
  ),
] as const;

// Selects the tab and reads its code: the pre's background and each token's colour, as computed
async function readCode(page: Page, name: string) {
  const tab = page.getByRole("tab", { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  const pre = page.getByRole("tabpanel", { name, exact: true }).locator("pre");
  // The exchange's tabs are drawn with the first answer
  await expect(pre).not.toHaveText(/^No re(quest|sponse) yet\.$/);
  return pre.evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    text: getComputedStyle(element).color,
    tokens: [
      ...new Set(
        [...element.querySelectorAll("span")].map(
          (span) => getComputedStyle(span).color,
        ),
      ),
    ],
  }));
}

// @spec("GAL-24")
test.describe("GAL-24: each highlighted tab shows its code in token colours at 4.5:1 on the scheme's surface", () => {
  // A dark browser with "Light" chosen on the staff page only: the rule is the frame's, shared by every page
  const ROWS = [
    ["light", undefined],
    ["dark", undefined],
    ["light", "Dark"],
  ] as const;
  for (const [path, tabs] of PAGES)
    for (const [preference, chosen] of [
      ...ROWS,
      ...(path === STAFF ? ([["dark", "Light"]] as const) : []),
    ])
      test(`${path}, ${preference} browser${chosen ? `, ${chosen} chosen` : ""}`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: preference });
        await open(page, path);
        if (chosen) {
          await page
            .getByRole("combobox", { name: "Colour scheme", exact: true })
            .selectOption({ label: chosen });
          await expect(page.locator("html")).toHaveAttribute(
            "data-scheme",
            chosen.toLowerCase(),
          );
        }
        const dark = chosen ? chosen === "Dark" : preference === "dark";
        for (const name of tabs) {
          const { background, tokens } = await readCode(page, name);
          expect(
            tokens.length,
            `${name}: at least 3 token colours`,
          ).toBeGreaterThanOrEqual(3);
          const surface = luminance(background);
          if (dark)
            expect(surface, `${name}: a dark surface`).toBeLessThan(0.1);
          else expect(surface, `${name}: a light surface`).toBeGreaterThan(0.5);
          expect(
            tokens
              .map((colour) => ({
                colour,
                ratio: contrast(colour, background),
              }))
              .filter(({ ratio }) => ratio < 4.5),
            `${name}: the token colours under 4.5:1 on ${background}`,
          ).toEqual([]);
        }
        if (path === STAFF) await expectNoPolicyBreak(page);
      });
});

// @spec("GAL-25")
test("GAL-25: under forced colours the tokens take the system's text colour", async ({
  page,
}, testInfo) => {
  // Chromium's emulation only (A11Y-11's stated limits)
  if (testInfo.project.name !== "chromium") return;
  await open(page, STAFF);
  await expect
    .poll(
      async () => (await readCode(page, "Component")).tokens.length,
      "could not check: fewer than three token colours",
    )
    .toBeGreaterThanOrEqual(3);
  await page.emulateMedia({ forcedColors: "active" });
  await expectForcedColours(page);
  const { text, tokens } = await readCode(page, "Component");
  expect(tokens).toEqual([text]);
});

// The page's `navigator.clipboard` replaced before the page loads: `writeText` records each text and resolves, or
// rejects without recording, or the clipboard is missing. The page clock is installed and runs in real time; a row that
// depends on when the status is emptied calls `holdClock` once the page is open, so the status is emptied only when the
// row runs the clock (no frame comes on a held clock: such a row never waits for one)
const holdClock = (page: Page) =>
  page.clock.pauseAt(new Date(Date.now() + 1000));
async function recordClipboard(
  page: Page,
  how: "record" | "refuse" | "missing",
): Promise<void> {
  await page.clock.install();
  await page.addInitScript((kind) => {
    const written: string[] = [];
    Object.assign(window, { __written: written });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value:
        kind === "missing"
          ? undefined
          : {
              writeText: (text: string) =>
                kind === "refuse"
                  ? Promise.reject(
                      new DOMException("refused", "NotAllowedError"),
                    )
                  : (written.push(text), Promise.resolve()),
            },
    });
  }, how);
}

const written = (page: Page) =>
  page.evaluate(() => (window as Window & { __written?: string[] }).__written);
const copy = (page: Page, name: string) =>
  page
    .getByRole("tabpanel", { name, exact: true })
    .getByRole("button", { name: "Copy", exact: true });
const status = (page: Page, name: string) =>
  page.getByRole("tabpanel", { name, exact: true }).getByRole("status");
const COMPONENT = readFileSync(
  join(import.meta.dirname, "..", "gallery", "StaffExample.svelte"),
  "utf8",
);

// @spec("GAL-26")
test.describe('GAL-26: "Copy" puts its panel\'s text on the clipboard and says so, or says it could not', () => {
  test("the Component tab: the file's text, Copied", async ({ page }) => {
    await recordClipboard(page, "record");
    await open(page, STAFF);
    await copy(page, "Component").click();
    await expect(status(page, "Component")).toHaveText("Copied");
    await expect.poll(() => written(page)).toEqual([COMPONENT]);
  });

  test("the Response tab: the panel's text, Copied", async ({ page }) => {
    await recordClipboard(page, "record");
    await open(page, STAFF);
    const name = "Response";
    await page.getByRole("tab", { name, exact: true }).click();
    const pre = page
      .getByRole("tabpanel", { name, exact: true })
      .locator("pre");
    await expect(pre).toContainText("Status 200");
    const text = await pre.textContent();
    await copy(page, name).click();
    await expect(status(page, name)).toHaveText("Copied");
    await expect.poll(() => written(page)).toEqual([text]);
  });

  test("the real clipboard (Chromium): the Server handler's text read back", async ({
    page,
  }, testInfo) => {
    // Chromium alone grants the clipboard to a test; Firefox and WebKit throw on the grant (reads.ts, paste)
    if (testInfo.project.name !== "chromium") return;
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, STAFF);
    // Chromium's clipboard carries over between tests in one worker: start from an empty one
    await page.evaluate(() => navigator.clipboard.writeText(""));
    const name = "Server handler";
    await page.getByRole("tab", { name, exact: true }).click();
    await copy(page, name).click();
    await expect(status(page, name)).toHaveText("Copied");
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(
        readFileSync(
          join(import.meta.dirname, "..", "src", "people.ts"),
          "utf8",
        ),
      );
  });

  for (const how of ["refuse", "missing"] as const)
    test(`${how === "refuse" ? "a refused write" : "no clipboard"}: Copy failed, nothing written`, async ({
      page,
    }) => {
      await recordClipboard(page, how);
      await open(page, STAFF);
      await copy(page, "Component").click();
      await expect(status(page, "Component")).toHaveText(
        "Copy failed: the browser refused the clipboard",
      );
      await settled(page);
      await expect(readOnce(() => written(page))).resolves.toEqual([]);
    });

  test("3 s after Copied: the status is emptied", async ({ page }) => {
    await recordClipboard(page, "record");
    await open(page, STAFF);
    await holdClock(page);
    await copy(page, "Component").click();
    await expect(status(page, "Component")).toHaveText("Copied");
    await page.clock.runFor(2999);
    await expect(status(page, "Component")).toHaveText("Copied");
    await page.clock.runFor(1);
    await expect(status(page, "Component")).toHaveText("");
  });

  test("Component, then Server handler: only the newest says Copied", async ({
    page,
  }) => {
    await recordClipboard(page, "record");
    await open(page, STAFF);
    await holdClock(page);
    await copy(page, "Component").click();
    await expect(status(page, "Component")).toHaveText("Copied");
    await page
      .getByRole("tab", { name: "Server handler", exact: true })
      .click();
    await copy(page, "Server handler").click();
    await expect(status(page, "Server handler")).toHaveText("Copied");
    await expect.poll(() => written(page)).toHaveLength(2);
    await page.getByRole("tab", { name: "Component", exact: true }).click();
    await expect(status(page, "Component")).toHaveText("");
  });

  test("a second press after Copied: emptied, then Copied again", async ({
    page,
  }) => {
    await recordClipboard(page, "record");
    await open(page, STAFF);
    await holdClock(page);
    await copy(page, "Component").click();
    await expect(status(page, "Component")).toHaveText("Copied");
    // Records each text the status shows from now on, so the emptying between the two is seen however short
    await status(page, "Component").evaluate((element) => {
      const seen: string[] = [];
      Object.assign(window, { __seen: seen });
      new MutationObserver(() => seen.push(element.textContent)).observe(
        element,
        { childList: true, characterData: true, subtree: true },
      );
    });
    await copy(page, "Component").click();
    await expect(status(page, "Component")).toHaveText("Copied");
    await expect.poll(() => written(page)).toEqual([COMPONENT, COMPONENT]);
    await expect
      .poll(() =>
        page.evaluate(() => (window as Window & { __seen?: string[] }).__seen),
      )
      .toEqual(["", "Copied"]);
  });
});
