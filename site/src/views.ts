// The views by URL parameter (spec/site.md section 5), read the same way by the list page (main.ts), the full page
// (full.ts) and the table page (TablePage.svelte, VIEW-06); the direction (FULL-08) by the full page alone

// The token set by URL (VIEW-01): `light` or `dark` marks the root element for the example token set; `none` defines no
// token; with no `tokens`, `absent` (the table page's is `none`). Returns any other value, which the page shows instead
// of its table (VIEW-03), or undefined for a known one
export function tokensOf(
  params: URLSearchParams,
  absent: "light" | "none" = "light",
): string | undefined {
  const tokens = params.get("tokens") ?? absent;
  if (tokens !== "light" && tokens !== "dark" && tokens !== "none")
    return tokens;
  if (tokens !== "none") document.documentElement.dataset.theme = tokens;
  return undefined;
}

// The direction by URL (FULL-08): `rtl` sets the root element right to left; absent, the page keeps its default.
// Returns any other value, which the page shows instead of its table, or undefined for a known one
export function directionOf(params: URLSearchParams): string | undefined {
  const dir = params.get("dir");
  if (dir === null) return undefined;
  if (dir !== "rtl") return dir;
  document.documentElement.dir = dir;
  return undefined;
}

// A variant by URL (VIEW-05, VIEW-02): not in it, not given; empty or 1, true; 0, false; any other text passed as given
export function variant(params: URLSearchParams, name: string): unknown {
  const value = params.get(name);
  if (value === null) return undefined;
  if (value === "" || value === "1") return true;
  return value === "0" ? false : value;
}
