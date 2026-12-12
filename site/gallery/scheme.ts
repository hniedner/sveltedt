// The gallery frame's scheme switch (spec/site.md, section 14, "the scheme switch"): "light" and "dark" set the root
// element's data-scheme, which a styling example's stylesheet honours beside its prefers-color-scheme query; "system"
// removes it. The choice is kept in the session's storage. A page whose example token set reads data-theme (the staff
// page, the entry page) has it set to the scheme in effect, the browser's preference for "system".
export type Scheme = "system" | "light" | "dark";

const KEY = "sveltedt-gallery-scheme";
const prefersDark = () => matchMedia("(prefers-color-scheme: dark)");

// Storage a browser blocks (a privacy mode) throws: the page then shows the browser's scheme and keeps no choice
export function storedScheme(): Scheme {
  try {
    const stored = sessionStorage.getItem(KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

export function applyScheme(scheme: Scheme): void {
  const root = document.documentElement;
  try {
    sessionStorage.setItem(KEY, scheme);
  } catch {
    // Not kept: the page shows the choice until it is left or the browser's scheme changes
  }
  if (scheme === "system") delete root.dataset.scheme;
  else root.dataset.scheme = scheme;
  if (root.dataset.theme !== undefined)
    root.dataset.theme =
      scheme === "system" ? (prefersDark().matches ? "dark" : "light") : scheme;
}

// Applies the stored choice, and again whenever the browser's preference changes while "system" is chosen
export function followScheme(): void {
  applyScheme(storedScheme());
  prefersDark().addEventListener("change", () => {
    if (storedScheme() === "system") applyScheme("system");
  });
}
