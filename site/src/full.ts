import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import FullPage from "./FullPage.svelte";
import { directionOf, tokensOf, variant } from "./views.ts";

// The full page's views by URL (spec/site.md FULL-03, FULL-04, FULL-08): the token set, the variants and the density
// as the list page reads them; `dir` and `rows` take only `rtl` and `none` (the table is given no rows), any other
// value is shown instead of the table; `pageSize` and `page`, numbers, reach the source and the pager unchecked;
// `stickyHeader`, with any value or none, turns the table's sticky header on (FULL-16)
const params = new URLSearchParams(location.search);
// The spacing view (FULL-09): the spacing stylesheet, a file of the build that the import links from the page's origin,
// before the table is mounted
if (params.has("spacing")) await import("./spacing.css");
const tokens = tokensOf(params);
const dir = directionOf(params);
const rows = params.get("rows");
// `status` takes `loading` and `stopped` only (FULL-07); any other value is shown instead of the table, as `rows`
const status = params.get("status");
const number = (name: string): number | undefined =>
  params.has(name) ? Number(params.get(name)) : undefined;

mount(FullPage, {
  target: document.body,
  props:
    tokens !== undefined
      ? { unknown: `Unknown tokens value: ${tokens}` }
      : dir !== undefined
        ? { unknown: `Unknown dir value: ${dir}` }
        : rows !== null && rows !== "none"
          ? { unknown: `Unknown rows value: ${rows}` }
          : status !== null && status !== "loading" && status !== "stopped"
            ? { unknown: `Unknown status value: ${status}` }
            : {
                status: status ?? undefined,
                striped: variant(params, "striped"),
                hover: variant(params, "hover"),
                cellBorders: variant(params, "cellBorders"),
                orderColumn: variant(params, "orderColumn"),
                density: params.get("density") ?? undefined,
                empty: rows === "none",
                pageSize: number("pageSize"),
                page: number("page"),
                stickyHeader: params.has("stickyHeader"),
              },
});
