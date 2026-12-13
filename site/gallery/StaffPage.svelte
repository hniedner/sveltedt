<script lang="ts">
  // The staff page (spec/site.md, section 14): the staff example answered in the browser by the static data mode, and
  // in tabs the example's source, the handler that answers, and the last request and its response, each highlighted
  import handler from "../src/people.ts?highlight";
  import { createStaticSend, type Exchange } from "../src/static-send.ts";
  import { requestTokens, responseTokens } from "./exchange.ts";
  import StaffExample from "./StaffExample.svelte";
  import component from "./StaffExample.svelte?highlight";
  import SchemeSwitch from "./SchemeSwitch.svelte";
  import Tabs from "./Tabs.svelte";

  let last = $state.raw<Exchange>();
  const send = createStaticSend((exchange) => {
    last = exchange;
  });

  const tabs = $derived([
    { id: "component", label: "Component", ...component },
    { id: "handler", label: "Server handler", ...handler },
    last === undefined
      ? { id: "request", label: "Request", text: "No request yet." }
      : {
          id: "request",
          label: "Request",
          tokens: requestTokens(last.request),
        },
    last === undefined
      ? { id: "response", label: "Response", text: "No response yet." }
      : {
          id: "response",
          label: "Response",
          tokens: responseTokens(
            last.status,
            last.status === 200 ? last.body : undefined,
          ),
        },
  ]);
</script>

<main>
  <p class="back">
    <a href="index.html"><span aria-hidden="true">←</span> All examples</a>
  </p>
  <SchemeSwitch />
  <h1>SvelteDT stylesheet</h1>
  <StaffExample {send} />
  <h2 id="source">Source</h2>
  <Tabs labelledby="source" {tabs} />
</main>
