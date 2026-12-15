<script lang="ts" generics="Row">
  import { DataTable } from "@coding_doc/sveltedt";
  import type { DataTableProps } from "@coding_doc/sveltedt";

  // The table, with the application's fallback in its place when a column's `value`, a `cell` or a `detail` throws
  // while a row is drawn: the table catches nothing they throw.
  const props: DataTableProps<Row> = $props();
</script>

<svelte:boundary>
  <DataTable {...props} />
  <!-- `reset` draws the table again: useful once the rows that threw are replaced -->
  {#snippet failed(_error, reset)}
    <p role="alert">The orders cannot be shown.</p>
    <button type="button" onclick={reset}>Try again</button>
  {/snippet}
</svelte:boundary>
