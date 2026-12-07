<script lang="ts">
  // The fixture of ROWS-04: a table of 600 rows, and a second table of 600 rows the page mounts when a test sets
  // `second.on`; each in its own wrapper marked data-instance
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableColumn } from "../src/lib/types.ts";
  import { second } from "./rows-flag.svelte.ts";

  interface Item {
    id: string;
  }

  const rows: Item[] = Array.from({ length: 600 }, (_, index) => ({
    id: `r${index + 1}`,
  }));
  const columns: DataTableColumn<Item>[] = [
    { id: "id", label: "Id", value: ({ row }) => row.id },
  ];
</script>

{#each second.on ? ["table-1", "table-2"] : ["table-1"] as instance (instance)}
  <div data-instance={instance}>
    <DataTable
      {rows}
      {columns}
      getRowId={({ row }: { row: Item }) => row.id}
      caption="Orders"
      regionLabel="Orders table"
    />
  </div>
{/each}
