<script lang="ts">
  import { DataTable, type DataTableColumn } from "@coding_doc/sveltedt";
  import { items, type Item } from "./items.ts";

  // A stub until the local data source is wired in (#381): the items as given, unsorted and unpaged
  const columns: DataTableColumn<Item>[] = [
    { id: "name", label: "Name", value: ({ row }) => row.name },
    { id: "region", label: "Region", value: ({ row }) => row.region },
    {
      id: "amount",
      label: "Amount",
      value: ({ row }) => row.amount.toFixed(2),
      align: "end",
    },
  ];
  const getRowId = ({ row }: { row: Item }): string => row.id;
</script>

<main>
  <h1>Local data</h1>
  <DataTable
    rows={[...items]}
    {columns}
    {getRowId}
    caption="Items"
    regionLabel="Items table"
  />
</main>
