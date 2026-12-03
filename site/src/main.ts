import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import ListPage from "./ListPage.svelte";

// The token set by URL (VIEW-01): `light`, the default, or `dark` marks the root element for the example token set;
// `none` defines no token; any other value is shown by the page instead of the table (VIEW-03)
const tokens = new URLSearchParams(location.search).get("tokens") ?? "light";
const known = tokens === "light" || tokens === "dark" || tokens === "none";
if (known && tokens !== "none") document.documentElement.dataset.theme = tokens;

mount(ListPage, {
  target: document.body,
  props: known ? {} : { unknownTokens: tokens },
});
