<script lang="ts">
  // The footer statements' stated limit: a column whose footer is a snippet that renders nothing still makes the
  // footer row show. One column, `footer` the snippet `nothing`
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableColumn } from "../src/lib/types.ts";

  interface Item {
    id: string;
    name: string;
  }
  const rows: Item[] = [{ id: "r1", name: "Beta" }];
  const columns: DataTableColumn<Item>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      footer: nothing,
    },
  ];
</script>

{#snippet nothing()}{/snippet}

<DataTable
  {rows}
  {columns}
  getRowId={({ row }: { row: Item }) => row.id}
  caption="Orders"
  regionLabel="Orders table"
/>
