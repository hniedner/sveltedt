<script lang="ts" generics="Row extends { readonly name: string }">
  // The child-row statements' stated limit: the application's `detail` snippet draws its link anew when `stamp`
  // changes (a keyed block), so focus on the old link falls to the page body. A link "Open <name>" in the detail row
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableProps } from "../src/lib/types.ts";

  const { stamp, ...props }: { stamp: number } & DataTableProps<Row> = $props();
</script>

{#snippet detail({ row }: { readonly row: Row })}
  {#key stamp}
    <a href="#open">Open {row.name}</a>
  {/key}
{/snippet}

<DataTable {...props} {detail} />
