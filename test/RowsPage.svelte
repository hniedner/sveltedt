<script lang="ts">
  // The fixture of ROWS-04: a table of 600 rows, and a second table of 600 rows the page mounts when a test sets
  // `fixture.second`; each in its own wrapper marked data-instance. `fixture.fresh` gives the first table 600 rows with
  // new ids
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableColumn } from "../src/lib/types.ts";
  import { fixture } from "./rows-flag.svelte.ts";

  interface Item {
    id: string;
  }

  const make = (prefix: string): Item[] =>
    Array.from({ length: 600 }, (_, index) => ({
      id: `${prefix}${index + 1}`,
    }));
  const rows = make("r");
  const fresh = make("n");
  // A row header first, so hydration also meets a body cell that is a th (THEME-67); the id is each row's last td
  const columns: DataTableColumn<Item>[] = [
    { id: "key", label: "Key", value: ({ row }) => row.id, rowHeader: true },
    { id: "id", label: "Id", value: ({ row }) => row.id },
  ];
</script>

{#each fixture.second ? ["table-1", "table-2"] : ["table-1"] as instance (instance)}
  <div data-instance={instance}>
    <DataTable
      rows={instance === "table-1" && fixture.fresh ? fresh : rows}
      {columns}
      getRowId={({ row }: { row: Item }) => row.id}
      caption="Orders"
      regionLabel="Orders table"
    />
  </div>
{/each}
