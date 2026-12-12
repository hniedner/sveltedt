// The gallery's highlighted source (spec/site.md, section 14, GAL-24 and GAL-25) against the site's own server, in
// each engine of playwright.config.ts; the forced-colours row in Chromium alone (A11Y-11's stated limits).
import { expect, test, type Page } from "./fixture.ts";
import { contrast } from "./colours.ts";
import { listOf, open } from "./csp.ts";
import { expectForcedColours } from "./forced.ts";
import { luminance } from "./gallery-look.ts";

const STAFF = "/gallery/staff.html";
const CODE = ["Component", "Server handler"] as const;
// Each example page and its highlighted tabs
const PAGES = [
  [STAFF, CODE],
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
            `${name}: at least three token colours`,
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
        if (path === STAFF) expect(await listOf(page)).toEqual([]);
      });
});

// @spec("GAL-25")
test("GAL-25: under forced colours the tokens take the system's text colour", async ({
  page,
}, testInfo) => {
  // Chromium's emulation only (A11Y-11's stated limits)
  if (testInfo.project.name !== "chromium") return;
  await open(page, STAFF);
  expect(
    (await readCode(page, "Component")).tokens.length,
    "could not check: fewer than three token colours",
  ).toBeGreaterThanOrEqual(3);
  await page.emulateMedia({ forcedColors: "active" });
  await expectForcedColours(page);
  const { text, tokens } = await readCode(page, "Component");
  expect(tokens).toEqual([text]);
});
