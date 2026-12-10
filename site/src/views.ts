// The views by URL parameter (spec/site.md section 5), read the same way by the list page (main.ts) and the full page
// (full.ts)

// The token set by URL (VIEW-01): `light`, the default, or `dark` marks the root element for the example token set;
// `none` defines no token. Returns any other value, which the page shows instead of its table (VIEW-03), or undefined
// for a known one
export function tokensOf(params: URLSearchParams): string | undefined {
  const tokens = params.get("tokens") ?? "light";
  if (tokens !== "light" && tokens !== "dark" && tokens !== "none")
    return tokens;
  if (tokens !== "none") document.documentElement.dataset.theme = tokens;
  return undefined;
}

// A variant by URL (VIEW-05, VIEW-02): not in it, not given; empty or 1, true; 0, false; any other text passed as given
export function variant(params: URLSearchParams, name: string): unknown {
  const value = params.get(name);
  if (value === null) return undefined;
  if (value === "" || value === "1") return true;
  return value === "0" ? false : value;
}
