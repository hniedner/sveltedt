<script lang="ts" generics="Row extends { readonly name: string }">
  // A11Y-51's fixture for an application that reacts to a change of `rows` with its own $effect, apart from the code
  // that writes the props: the effect moves focus to the button "Outside the table" that this fixture draws beside
  // the table. Every prop passes through to test/DetailTable.svelte
  import DetailTable from "./DetailTable.svelte";
  import type { DataTableProps } from "../src/lib/types.ts";

  const props: DataTableProps<Row> = $props();
  let outside: HTMLButtonElement | undefined;
  $effect(() => {
    void props.rows;
    outside?.focus();
  });
</script>

<DetailTable {...props} />
<button bind:this={outside} type="button">Outside the table</button>
