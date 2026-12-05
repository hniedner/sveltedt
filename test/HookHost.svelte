<script lang="ts">
  // THEME-29's host: the application's reactive state, which the class hooks read. `hot` is a `$state` variable, and
  // `rows` is held in `$state.raw`, so a row is replaced by a new object and never changed in place. The test changes
  // them through setHot and setRows, as the application's own code would.
  import { untrack } from "svelte";
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableColumn, DataTableProps } from "../src/lib/types.ts";

  interface Item {
    id: string;
    name: string;
    code: string;
  }

  const { initialRows, hook }: { initialRows: Item[]; hook: string } = $props();

  let hot = $state("r1");
  let rows = $state.raw(untrack(() => initialRows));
  export function setHot(id: string): void {
    hot = id;
  }
  export function setRows(next: Item[]): void {
    rows = next;
  }

  const columns: DataTableColumn<Item>[] = [
    { id: "name", label: "Name", value: ({ row }) => row.name },
    { id: "code", label: "Code", value: ({ row }) => row.code },
  ];
  // The four hooks of THEME-29's table, and one that starts throwing once `hot` is r2, named by the test
  type Hooks = Pick<DataTableProps<Item>, "rowClass" | "cellClass">;
  const hooks: Record<string, Hooks> = {
    rowHot: { rowClass: ({ row }) => (hot === row.id ? "hot" : "") },
    cellHot: {
      cellClass: ({ row, column }) =>
        column.id === "code" && hot === row.id ? "hot" : "",
    },
    rowNew: {
      rowClass: ({ row }) =>
        row.name === "Beta" ? "hot" : row.name === "gamma" ? "new" : "",
    },
    cellNew: {
      cellClass: ({ row, column }) =>
        column.id === "name" && row.name === "gamma" ? "new" : "",
    },
    rowThrowsLater: {
      rowClass: ({ row }) => {
        if (hot === "r2") throw new Error("boom-7f3a-secret");
        return hot === row.id ? "hot" : "";
      },
    },
  };
  const given = $derived(hooks[hook] ?? {});
</script>

<DataTable
  {rows}
  {columns}
  getRowId={({ row }: { row: Item }) => row.id}
  caption="Orders"
  regionLabel="Orders table"
  rowClass={given.rowClass}
  cellClass={given.cellClass}
/>
