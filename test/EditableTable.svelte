<script lang="ts">
  // A page whose Name column has a `cell` only while it is edited: the same column object, whose `cell` reads the flag.
  // With `own` the columns are the page's own $state, sticky, and `change` changes the first one in place
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableColumn } from "../src/lib/types.ts";
  import { flag } from "./flag.svelte.ts";

  interface Item {
    id: string;
    name: string;
  }

  const { rows, own = false }: { rows: readonly Item[]; own?: boolean } =
    $props();
  const held: DataTableColumn<Item>[] = $state([
    { id: "name", label: "Name", value: ({ row }) => row.name, sticky: true },
  ]);
  export function change(what: "cell" | "rowHeader"): void {
    Object.assign(
      held[0],
      what === "cell" ? { cell: edit } : { rowHeader: true },
    );
  }
  const columns: DataTableColumn<Item>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      get cell() {
        return flag.on ? edit : undefined;
      },
    },
  ];
</script>

{#snippet edit({ row }: { row: Item })}<b>Edit {row.name}</b>{/snippet}

<DataTable
  {rows}
  columns={own ? held : columns}
  getRowId={({ row }: { row: Item }) => row.id}
  caption="Items"
  regionLabel="Items table"
/>
