<script lang="ts" generics="Row">
  // The table with a `panels` snippet declared in markup, as a consumer writes one, holding the application's own
  // button "Own" inside the table's root; every other prop passes through
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableProps } from "../src/lib/types.ts";

  const props: DataTableProps<Row> = $props();
</script>

{#snippet panels()}
  <button type="button">Own</button>
{/snippet}

<DataTable {...props} {panels} />
