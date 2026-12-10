import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import FullPage from "./FullPage.svelte";
import { tokensOf, variant } from "./views.ts";
import spacing from "./spacing.css?url";

// The full page's views by URL (spec/site.md FULL-03, FULL-04): the token set, the variants and the density as the
// list page reads them; `rows` takes only `none` (the table is given no rows), any other value is shown instead of
// the table; `pageSize` and `page`, numbers, reach the source and the pager unchecked
const params = new URLSearchParams(location.search);
// The spacing view (FULL-08): the spacing stylesheet, a file of the build, linked from the page's origin
if (params.has("spacing")) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = spacing;
  document.head.append(link);
}
const tokens = tokensOf(params);
const rows = params.get("rows");
const number = (name: string): number | undefined =>
  params.has(name) ? Number(params.get(name)) : undefined;

mount(FullPage, {
  target: document.body,
  props:
    tokens !== undefined
      ? { unknown: `Unknown tokens value: ${tokens}` }
      : rows !== null && rows !== "none"
        ? { unknown: `Unknown rows value: ${rows}` }
        : {
            striped: variant(params, "striped"),
            hover: variant(params, "hover"),
            cellBorders: variant(params, "cellBorders"),
            density: params.get("density") ?? undefined,
            empty: rows === "none",
            pageSize: number("pageSize"),
            page: number("page"),
          },
});
