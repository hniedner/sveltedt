<script lang="ts">
  // An application that sets the search at once and awaits the rows for it, as `experimental.async` lets it
  import DataTable from "../../src/lib/DataTable.svelte";
  import type { DataTableColumn } from "../../src/lib/types.ts";

  interface Item {
    readonly id: string;
  }
  const { rowsOf }: { rowsOf: (search: string) => Promise<Item[]> } = $props();
  const columns: DataTableColumn<Item>[] = [
    { id: "id", label: "Id", value: ({ row }) => row.id },
  ];
  const getRowId = ({ row }: { row: Item }): string => row.id;
  const onsearch = (text: string): void => {
    search = text;
  };
  let search = $state("");
  const rows = $derived(await rowsOf(search));
</script>

<DataTable
  {rows}
  {columns}
  {getRowId}
  caption="Orders"
  regionLabel="Orders table"
  {search}
  searchDelay={0}
  {onsearch}
/>
