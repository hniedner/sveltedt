<script lang="ts">
  // An application that holds `pointedRow` in its own state (#1802), so only that prop changes when a test sets it, as
  // in an application's markup. Testing Library's `rerender` replaces all props, which calls every hook again
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableProps } from "../src/lib/types.ts";

  interface Item {
    id: string | number;
    name: string;
  }
  type Given = Pick<
    DataTableProps<Item>,
    "rows" | "columns" | "getRowId" | "rowClass" | "cellClass" | "onpointrow"
  >;
  const { rows, columns, getRowId, rowClass, cellClass, onpointrow }: Given =
    $props();
  let pointedRow = $state<string | null>(null);
  export function setPointedRow(id: string): void {
    pointedRow = id;
  }
</script>

<DataTable
  {rows}
  {columns}
  {getRowId}
  {rowClass}
  {cellClass}
  {onpointrow}
  {pointedRow}
  caption="Orders"
  regionLabel="Orders table"
/>
