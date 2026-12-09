import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import ListPage from "./ListPage.svelte";

// The token set by URL (VIEW-01): `light`, the default, or `dark` marks the root element for the example token set;
// `none` defines no token; any other value is shown by the page instead of the table (VIEW-03)
const params = new URLSearchParams(location.search);
const tokens = params.get("tokens") ?? "light";
const known = tokens === "light" || tokens === "dark" || tokens === "none";
if (known && tokens !== "none") document.documentElement.dataset.theme = tokens;
// A variant by URL (VIEW-05): not in it, not given; empty or 1, true; 0, false; any other text passed as given. The
// density by URL (VIEW-02): not in it, not given; any text passed as given
const variant = (name: string): unknown => {
  const value = params.get(name);
  if (value === null) return undefined;
  if (value === "" || value === "1") return true;
  return value === "0" ? false : value;
};

mount(ListPage, {
  target: document.body,
  props: known
    ? {
        striped: variant("striped"),
        hover: variant("hover"),
        density: params.get("density") ?? undefined,
      }
    : { unknownTokens: tokens },
});
