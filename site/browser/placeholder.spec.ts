// The search field's placeholder (spec/table.md THEME-66) on the host pages of THEME-10 with the controls of THEME-51
// and the message `searchPlaceholder` "Name or id" (?controls&placeholder): the controls' muted colour at full
// opacity, legible against the page. The placeholder is read as the field's `::placeholder`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "./fixture.ts";
import { exampleSets, TOKEN_SET } from "../../scripts/check-stylesheet.ts";
import { computed, contrast, MUTED, setMutedAndBorder } from "./colours.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const sets = exampleSets(readFileSync(join(ROOT, TOKEN_SET), "utf8"));
const value = (name: string, set: "light" | "dark"): string => {
  const found = sets[set].get(name);
  if (found === undefined)
    throw new Error(`could not check: ${name} not in the ${set} set`);
  return found;
};

// The control border's fallback, as SORT-29 computes it
const EDGE = "color-mix(in srgb, CanvasText 55%, Canvas)";
const WORDS = "Name or id";
const HOSTS = ["/host-none.html", "/host-bootstrap.html"];
const SCHEMES = ["light", "dark"] as const;

async function start(page: Page, host: string): Promise<Locator> {
  await page.goto(`${host}?controls&placeholder`);
  const field = page.getByRole("searchbox", { name: "Search" });
  await expect(field).toBeVisible();
  return field;
}

// The engine's own computed values of `::placeholder`, and the attribute the pseudo-element belongs to
const read = (field: Locator) =>
  field.evaluate((element) => {
    const style = getComputedStyle(element, "::placeholder");
    return {
      color: style.color,
      opacity: style.opacity,
      placeholder: element.getAttribute("placeholder"),
    };
  });

// The first opaque background from the field up; the canvas where none is
async function pageOf(page: Page, field: Locator): Promise<string> {
  const background = await field.evaluate((element) => {
    for (let at: Element | null = element; at; at = at.parentElement) {
      const colour = getComputedStyle(at).backgroundColor;
      if (!/(rgba\(.*, 0\)|transparent)$/.test(colour)) return colour;
    }
    return null;
  });
  return background ?? (await computed(page, "Canvas"));
}

async function useScheme(page: Page, scheme: string): Promise<void> {
  const light = await computed(page, "Canvas");
  await page.evaluate((name) => {
    document.documentElement.style.colorScheme = name;
  }, scheme);
  // The page starts in the light scheme, so only the dark one changes the canvas
  await expect
    .poll(
      async () => (await computed(page, "Canvas")) !== light,
      `could not check: the ${scheme} scheme is not in effect`,
    )
    .toBe(scheme === "dark");
}

// @spec("THEME-66")
test.describe("THEME-66, the search field's placeholder: the muted colour at full opacity, at least 4.5:1 against the page", () => {
  for (const host of HOSTS)
    for (const scheme of SCHEMES) {
      // Bootstrap keeps its white body under a dark scheme, where the fallback is a light grey: THEME-66's stated case
      if (host === "/host-bootstrap.html" && scheme === "dark") continue;
      test(`${host}, the ${scheme} colour scheme, no token: the colour is the control border, the opacity "1", the contrast at least 4.5`, async ({
        page,
      }) => {
        const field = await start(page, host);
        await useScheme(page, scheme);
        const edge = await computed(page, EDGE);
        await expect
          .poll(() => read(field), "the placeholder")
          .toEqual({ color: edge, opacity: "1", placeholder: WORDS });
        const found = await read(field);
        const background = await pageOf(page, field);
        expect(
          contrast(found.color, background),
          `the placeholder ${found.color} on ${background}`,
        ).toBeGreaterThanOrEqual(4.5);
      });
    }

  for (const host of HOSTS)
    test(`${host}, --sdt-control-border set on the root element: the colour is the token's value`, async ({
      page,
    }) => {
      const field = await start(page, host);
      await page.evaluate(() => {
        document.documentElement.style.setProperty(
          "--sdt-control-border",
          "rgb(1, 2, 3)",
        );
      });
      await expect
        .poll(async () => (await read(field)).color, "the placeholder's colour")
        .toBe("rgb(1, 2, 3)");
      await expect(field).toHaveAttribute("placeholder", WORDS);
    });

  for (const host of HOSTS)
    for (const border of [true, false])
      test(`${host}, --sdt-control-muted set on the root element, ${border ? "and another --sdt-control-border" : "alone"}: the colour is --sdt-control-muted's value`, async ({
        page,
      }) => {
        const field = await start(page, host);
        await setMutedAndBorder(page);
        if (!border)
          await page.evaluate(() =>
            document.documentElement.style.removeProperty(
              "--sdt-control-border",
            ),
          );
        await expect
          .poll(
            async () => (await read(field)).color,
            "the placeholder's colour",
          )
          .toBe(MUTED);
      });

  for (const set of SCHEMES)
    test(`the ${set} set of the example token set: the contrast is at least 4.5`, async ({
      page,
    }) => {
      const field = await start(page, "/host-none.html");
      await useScheme(page, set);
      // The root's token and the body's background, as the example page gives them (through the CSSOM, which the
      // site's policy allows)
      await page.evaluate(
        ({ border, surface }) => {
          document.documentElement.style.setProperty(
            "--sdt-control-muted",
            border,
          );
          document.body.style.backgroundColor = surface;
        },
        {
          border: value("--sdt-control-muted", set),
          surface: value("--sdt-surface", set),
        },
      );
      const border = await computed(page, value("--sdt-control-muted", set));
      await expect
        .poll(async () => (await read(field)).color, "the placeholder's colour")
        .toBe(border);
      const surface = await computed(page, value("--sdt-surface", set));
      await expect
        .poll(() => pageOf(page, field), "the body's background is the surface")
        .toBe(surface);
      expect(
        contrast(border, surface),
        `the border ${border} on ${surface}`,
      ).toBeGreaterThanOrEqual(4.5);
      await expect(field).toHaveAttribute("placeholder", WORDS);
    });
});
