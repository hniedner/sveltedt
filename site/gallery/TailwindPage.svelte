<script lang="ts">
  // The Tailwind 4 page (spec/site.md, section 14): the Tailwind example styled by tailwind.css, beside the gallery's
  // frame, and in tabs the stylesheet, the example's source and the handler that answers
  import handler from "../src/people.ts?raw";
  import { createStaticSend } from "../src/static-send.ts";
  import SchemeSwitch from "./SchemeSwitch.svelte";
  import Tabs from "./Tabs.svelte";
  import TailwindExample from "./TailwindExample.svelte";
  import component from "./TailwindExample.svelte?raw";
  import stylesheet from "./tailwind.css?raw";

  const send = createStaticSend(() => {});
  const tabs = [
    { id: "stylesheet", label: "Stylesheet", text: stylesheet },
    { id: "component", label: "Component", text: component },
    { id: "handler", label: "Server handler", text: handler },
  ];
</script>

<main>
  <SchemeSwitch />
  <h1>Tailwind 4</h1>
  <p><a href="index.html">All examples</a></p>
  <TailwindExample {send} />
  <h2 id="source">Source</h2>
  <Tabs labelledby="source" {tabs} />
</main>
