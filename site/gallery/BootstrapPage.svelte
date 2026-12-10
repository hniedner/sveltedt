<script lang="ts">
  // The Bootstrap 5.3 page (spec/site.md, section 14): the staff example styled by bootstrap.css alone, beside the
  // package's stylesheet and the gallery's frame, and in tabs the stylesheet, the example's source and the handler that
  // answers
  import handler from "../src/people.ts?raw";
  import { createStaticSend } from "../src/static-send.ts";
  import stylesheet from "./bootstrap.css?raw";
  import StaffExample from "./StaffExample.svelte";
  import component from "./StaffExample.svelte?raw";
  import SchemeSwitch from "./SchemeSwitch.svelte";
  import Tabs from "./Tabs.svelte";

  const send = createStaticSend(() => {});
  const tabs = [
    { id: "stylesheet", label: "Stylesheet", text: stylesheet },
    { id: "component", label: "Component", text: component },
    { id: "handler", label: "Server handler", text: handler },
  ];
</script>

<main>
  <SchemeSwitch />
  <h1>Bootstrap 5.3</h1>
  <p><a href="index.html">All examples</a></p>
  <div class="card">
    <StaffExample {send} />
  </div>
  <h2 id="source">Source</h2>
  <Tabs labelledby="source" {tabs} />
</main>
