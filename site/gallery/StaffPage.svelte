<script lang="ts">
  // The staff page (spec/site.md, section 14): the staff example answered in the browser by the static data mode, and
  // in tabs the example's source, the handler that answers and the last request and response
  import handler from "../src/people.ts?highlight";
  import { createStaticSend, type Exchange } from "../src/static-send.ts";
  import StaffExample from "./StaffExample.svelte";
  import component from "./StaffExample.svelte?highlight";
  import SchemeSwitch from "./SchemeSwitch.svelte";
  import Tabs from "./Tabs.svelte";

  let last = $state.raw<Exchange>();
  const send = createStaticSend((exchange) => {
    last = exchange;
  });

  // The request's parameters decoded, one per line; an empty line; the status; for 200, the body as JSON
  const exchange = $derived(
    last === undefined
      ? "No request yet."
      : [
          ...[...new URLSearchParams(last.request)].map(
            ([key, value]) => `${key}=${value}`,
          ),
          "",
          `Status ${String(last.status)}`,
          ...(last.status === 200 ? [JSON.stringify(last.body, null, 2)] : []),
        ].join("\n"),
  );
  const tabs = $derived([
    { id: "component", label: "Component", ...component },
    { id: "handler", label: "Server handler", ...handler },
    { id: "exchange", label: "Request and response", text: exchange },
  ]);
</script>

<main>
  <SchemeSwitch />
  <h1>SvelteDT stylesheet</h1>
  <p><a href="index.html">All examples</a></p>
  <StaffExample {send} />
  <h2 id="source">Source</h2>
  <Tabs labelledby="source" {tabs} />
</main>
