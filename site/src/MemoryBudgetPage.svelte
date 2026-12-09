<script lang="ts">
  import { flushSync } from "svelte";
  import MemorySource from "./MemorySource.svelte";

  // PRD-P4's memory page (budget-memory.ts): the source is created only when the test starts it, after the heap has
  // been read with the rows alone
  let started = $state(false);
  export const start = (): void => {
    started = true;
    flushSync();
  };
</script>

{#if started}
  <MemorySource />
{/if}
