<!--
@component
The pager's page-size select on its own, for the start of the line above the table. Its props are
{@link PageSizeProps}.
-->
<script lang="ts">
  import { faultLine } from "./faults.js";
  import { defaultPageSizeMessages, mergeMessages } from "./messages.js";
  import { validatePageSize } from "./pager.js";
  import SizeSelect from "./parts/SizeSelect.svelte";
  import type { PageSizeProps } from "./types.js";

  const props: PageSizeProps = $props();
  const words = $derived(
    mergeMessages(defaultPageSizeMessages, props.messages),
  );
  const fault = $derived(validatePageSize(props));
  // The cause of a fault goes to the developer, once for each change of the code, and never on the server (PAGE-41)
  $effect(() => {
    if (fault !== null) console.error(faultLine(fault));
  });
</script>

{#if fault !== null}
  <div role="alert">{words.invalidInput}</div>
{:else}
  <SizeSelect
    limit={props.limit}
    sizes={props.sizes}
    onsize={props.onsize}
    {words}
  />
{/if}
