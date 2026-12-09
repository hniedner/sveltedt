<script lang="ts">
  import { flushSync } from "svelte";
  import MemorySource from "./MemorySource.svelte";

  // PRD-P4's memory page (budget-memory.ts): the source is created only when the test starts it, after the heap has
  // been read with the rows alone. The page shows its heading and no table (POL-04)
  let started = $state(false);
  export const start = (): void => {
    started = true;
    flushSync();
  };
</script>

<main>
  <h1>Local source memory</h1>
  {#if started}
    <MemorySource />
  {/if}
</main>
