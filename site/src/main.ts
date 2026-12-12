import { mount } from "svelte";
import "./app.css";
import "@coding_doc/sveltedt/styles.css";
import "./example-tokens.css";
import ListPage from "./ListPage.svelte";
import { tokensOf, variant } from "./views.ts";

const params = new URLSearchParams(location.search);
const unknownTokens = tokensOf(params);
// The density by URL (VIEW-02): not in it, not given; any text passed as given. The variants as VIEW-05 and VIEW-02
// read them
mount(ListPage, {
  target: document.body,
  props:
    unknownTokens === undefined
      ? {
          striped: variant(params, "striped"),
          hover: variant(params, "hover"),
          cellBorders: variant(params, "cellBorders"),
          orderColumn: variant(params, "orderColumn"),
          density: params.get("density") ?? undefined,
        }
      : { unknownTokens },
});
