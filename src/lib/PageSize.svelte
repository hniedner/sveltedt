<!--
@component
The pager's page-size select on its own, for the start of the line above the table. Its props are
{@link PageSizeProps}.
-->
<script lang="ts">
  import { faultLine } from "./faults.js";
  import { defaultPageSizeMessages, mergeMessages } from "./messages.js";
  import { validatePageSize } from "./pager.js";
  import { keepFormOnEnter } from "./parts/popover.svelte.js";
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
  // sizes given as null is no sizes, as left out (PAGE-15)
  const sizes = $derived(props.sizes ?? []);

  // The select shows `limit` again until the consumer passes a new one (PAGE-22)
  function choose(event: Event & { currentTarget: HTMLSelectElement }): void {
    const size = Number(event.currentTarget.value);
    event.currentTarget.value = String(props.limit);
    props.onsize(size);
  }
</script>

{#if fault !== null}
  <div role="alert">{words.invalidInput}</div>
{:else if sizes.length > 0}
  <!-- sdt-size is internal: the stylesheet puts this label at the start of the line above the table (THEME-60) -->
  <label class="sdt-size">
    {words.sizeLabel}
    <select
      class="sdt-field"
      value={props.limit}
      onchange={choose}
      onkeydown={keepFormOnEnter}
    >
      {#each sizes as size (size)}
        <option value={size}>{words.sizeOption(size)}</option>
      {/each}
    </select>
  </label>
{/if}
