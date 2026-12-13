<script lang="ts">
  // The Tailwind 4 page (spec/site.md, section 14): the Tailwind example styled by tailwind.css, beside the gallery's
  // frame, and in tabs the stylesheet, the example's source and the handler that answers
  import handler from "../src/people.ts?highlight";
  import { createStaticSend } from "../src/static-send.ts";
  import SchemeSwitch from "./SchemeSwitch.svelte";
  import Tabs from "./Tabs.svelte";
  import TailwindExample from "./TailwindExample.svelte";
  import component from "./TailwindExample.svelte?highlight";
  import stylesheet from "./tailwind.css?highlight";

  const send = createStaticSend(() => {});
  const tabs = [
    { id: "stylesheet", label: "Stylesheet", ...stylesheet },
    { id: "component", label: "Component", ...component },
    { id: "handler", label: "Server handler", ...handler },
  ];
</script>

<main>
  <p class="back">
    <a href="index.html"><span aria-hidden="true">←</span> All examples</a>
  </p>
  <SchemeSwitch />
  <h1>Tailwind 4</h1>
  <TailwindExample {send} />
  <h2 id="source">Source</h2>
  <Tabs labelledby="source" {tabs} />
</main>
