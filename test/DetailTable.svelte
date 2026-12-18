<script lang="ts" generics="Row extends { readonly name: string }">
  // The child-row statements' fixture: the table with the `detail` snippet declared in markup, as a consumer writes
  // one, holding a paragraph "More about <name>" and a link "Open <name>". A test that passes `detail` itself (a
  // value of another type, or undefined) replaces the snippet; every other prop passes through
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableProps } from "../src/lib/types.ts";

  const props: DataTableProps<Row> = $props();
</script>

{#snippet detail({ row }: { readonly row: Row })}
  <p>More about {row.name}</p>
  <a href="#open">Open {row.name}</a>
{/snippet}

<DataTable {...props} detail={"detail" in props ? props.detail : detail} />
