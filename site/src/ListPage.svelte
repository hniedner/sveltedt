<script lang="ts">
  import {
    DataTable,
    Pagination,
    type DataTableColumn,
    type DataTableDensity,
    type DataTableSortEntry,
  } from "@coding_doc/sveltedt";
  import { longOrders, type Order } from "./orders.ts";

  // A `tokens` value the page does not know, shown instead of the table (VIEW-03); not given for a known one. The
  // variants as the URL gives them (VIEW-05, VIEW-02): not in it, not given; empty or 1, true; 0, false; any other
  // text as given; the density as the URL gives it, any text (VIEW-02)
  const {
    unknownTokens,
    striped,
    hover,
    cellBorders,
    orderColumn,
    density,
  }: {
    unknownTokens?: string;
    striped?: unknown;
    hover?: unknown;
    cellBorders?: unknown;
    orderColumn?: unknown;
    density?: string;
  } = $props();

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
  ];
  // The page sorts its own long list, as an application asks its server to: the site's server answers files only
  let sort = $state<DataTableSortEntry[]>([]);
  let offset = $state(0);
  let limit = $state(25);
  // A sort draws from the first page, as DataTables does
  function onsort(next: DataTableSortEntry[]): void {
    sort = next;
    offset = 0;
  }
  function onpage(next: number): void {
    offset = next;
  }
  // The offset of the page of the new size that holds the first row shown, as DataTables and CONN-27 do
  function onsize(next: number): void {
    offset -= offset % next;
    limit = next;
  }
  const sorted = $derived(
    sort[0] === undefined
      ? longOrders
      : // By the order's number, so "Order 100" follows "Order 99" (LIST-03)
        longOrders.toSorted(
          (a, b) =>
            a.name.localeCompare(b.name, undefined, { numeric: true }) *
            (sort[0]?.direction === "desc" ? -1 : 1),
        ),
  );
  const rows = $derived(sorted.slice(offset, offset + limit));
  // Typed here, not inline: svelte-check infers an inline callback's row type, but the type-aware lint does not
  // and reads it as any
  const getRowId = ({ row }: { row: Order }): string => row.id;
</script>

<main>
  {#if unknownTokens !== undefined}
    <p>Unknown tokens value: {unknownTokens}</p>
  {:else}
    <h1>Orders</h1>
    <DataTable
      {rows}
      {columns}
      {getRowId}
      caption="Orders"
      regionLabel="Orders table"
      {sort}
      {onsort}
      striped={striped as boolean | undefined}
      hover={hover as boolean | undefined}
      cellBorders={cellBorders as boolean | undefined}
      orderColumn={orderColumn as boolean | undefined}
      density={density as DataTableDensity | undefined}
    />
    <Pagination
      {offset}
      {limit}
      total={sorted.length}
      label="Orders pages"
      sizes={[5, 10, 25, 100, 1000]}
      {onpage}
      {onsize}
    />
  {/if}
</main>
