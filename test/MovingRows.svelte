<script lang="ts">
  // Rows of a local source sorted by name, each with a button that gives it another name, so the row moves; the column
  // sticks (src/lib/local/moving-row.test.ts)
  import DataTable from "../src/lib/DataTable.svelte";
  import { createLocalSource } from "../src/lib/local/index.ts";
  import type { DataTableColumn } from "../src/lib/types.ts";

  interface Row {
    id: string;
    name: string;
  }
  let rows = $state.raw<Row[]>(
    ["a", "b", "c", "d"].map((id) => ({ id, name: id })),
  );
  export function rename(id: string, name: string): void {
    rows = rows.map((row) => (row.id === id ? { id, name } : row));
  }
  export function replace(ids: readonly string[]): void {
    rows = ids.map((id) => ({ id, name: id }));
  }
  const source = createLocalSource({
    rows: () => rows,
    columns: { name: {} },
    locale: "en",
    query: { limit: 10, sort: [{ id: "name", direction: "asc" }] },
  });
  const columns: DataTableColumn<Row>[] = [
    {
      id: "name",
      label: "Name",
      sticky: true,
      sortable: ["asc", "desc"],
      value: ({ row }) => row.name,
      cell: button,
    },
  ];
  const getRowId = ({ row }: { row: Row }): string => row.id;
</script>

{#snippet button({ row }: { row: Row })}
  <button type="button" onclick={() => rename(row.id, "z")}>{row.id}</button>
{/snippet}
<DataTable
  {...source.table}
  {columns}
  {getRowId}
  caption="Rows"
  regionLabel="Rows table"
/>
