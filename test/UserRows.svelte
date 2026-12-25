<script lang="ts">
  // The local-rows guide's table over the rows a load gives, with a search
  import DataTable from "../src/lib/DataTable.svelte";
  import { createLocalSource } from "../src/lib/local/index.ts";
  import type { DataTableColumn } from "../src/lib/types.ts";

  interface Row {
    id: string;
    name: string;
  }
  const { rows }: { rows: Row[] } = $props();
  const source = createLocalSource<Row>({
    rows: () => rows,
    columns: { name: {} },
    locale: "en",
    query: { limit: 10 },
  });
  const columns: DataTableColumn<Row>[] = [
    { id: "name", label: "Name", value: ({ row }) => row.name },
  ];
  const getRowId = ({ row }: { row: Row }): string => row.id;
</script>

<DataTable
  {...source.table}
  {columns}
  {getRowId}
  caption="Rows"
  regionLabel="Rows table"
/>
