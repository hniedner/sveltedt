// Colours as a page computes them, and WCAG 2's contrast of two, for the look and variant tests (THEME-59, THEME-62,
// THEME-64)
import { expect, type Locator, type Page } from "@playwright/test";

// The stripe's fallback (THEME-62), with no token defined
export const STRIPE = "color-mix(in srgb, CanvasText 4%, Canvas)";
// The control border's fallback (SORT-29), the muted marks' colour with no token defined
export const EDGE = "color-mix(in srgb, CanvasText 55%, Canvas)";

// A colour as the page computes it: the value of an element the test gives the colour through the CSSOM (the site's
// CSP refuses a style attribute but allows the CSSOM), as THEME-52 computes a system colour
export const computed = (page: Page, colour: string) =>
  page.evaluate((value) => {
    const element = document.createElement("div");
    element.style.color = value;
    document.body.append(element);
    const result = getComputedStyle(element).color;
    element.remove();
    return result;
  }, colour);

// `--sdt-control-muted` and another colour as `--sdt-control-border` on the root element, so a row tells the
// controls' muted colour (SORT-29) from the border
export const MUTED = "rgb(1, 2, 3)";
export const BORDER = "rgb(4, 5, 6)";
export const setMutedAndBorder = (page: Page) =>
  page.evaluate(
    ([muted, border]) => {
      const root = document.documentElement.style;
      root.setProperty("--sdt-control-muted", muted);
      root.setProperty("--sdt-control-border", border);
    },
    [MUTED, BORDER],
  );

// The channels of a computed colour, 0 to 1, as the engines write it: rgb()/rgba() or color(srgb ...)
export function channels(colour: string): number[] {
  const rgb = /^rgba?\(([^)]*)\)$/.exec(colour);
  if (rgb) {
    const [r, g, b, a = "1"] = rgb[1].split(/[\s,/]+/).filter(Boolean);
    return [...[r, g, b].map((v) => Number(v) / 255), Number(a)];
  }
  const srgb = /^color\(srgb ([^)]*)\)$/.exec(colour);
  if (!srgb) throw new Error(`unread colour ${colour}`);
  const [r, g, b, a = "1"] = srgb[1].split(/[\s/]+/).filter(Boolean);
  return [r, g, b, a].map(Number);
}
// WCAG 2's contrast ratio of two opaque colours
export function contrast(one: string, two: string): number {
  const luminance = (colour: string) => {
    const [r, g, b, a] = channels(colour);
    expect(a, `${colour} is opaque`).toBe(1);
    const linear = (v: number) =>
      v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  };
  const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

// The header's background as SORT-29 reads it: the first opaque `background-color` from the cell up, `Canvas` where
// none is
export async function headerBackground(cell: Locator): Promise<string> {
  const found = await cell.evaluate((start) => {
    for (let at: Element | null = start; at; at = at.parentElement) {
      const background = getComputedStyle(at).backgroundColor;
      if (!/(rgba\(.*, 0\)|transparent)$/.test(background)) return background;
    }
    return null;
  });
  return found ?? computed(cell.page(), "Canvas");
}
