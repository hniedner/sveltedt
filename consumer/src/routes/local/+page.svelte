<script lang="ts">
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import { orders } from "../../lib/orders.ts";
  import type { Order } from "../../lib/orders.ts";

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
  ];

  // The rows the application holds, sorted, filtered, searched and paged in the browser, and on the server for the
  // first page. `rows` is read again when what it reads changes; here the list is fixed.
  const source = createLocalSource<Order>({
    rows: () => orders,
    columns: { name: {} },
    locale: "en",
    query: { limit: 5 },
  });
</script>

<DataTable
  rows={source.table.rows}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  status={source.table.status}
  busy={source.table.busy}
  searchDelay={source.table.searchDelay}
  sort={source.table.sort}
  onsort={source.table.onsort}
  search={source.table.search}
  onsearch={source.table.onsearch}
  filters={source.table.filters}
  onfilter={source.table.onfilter}
  onclearfilter={source.table.onclearfilter}
  onclearfilters={source.table.onclearfilters}
  onreset={source.table.onreset}
/>
{#if source.pager}
  <Pagination
    offset={source.pager.offset}
    limit={source.pager.limit}
    total={source.pager.total}
    unfilteredTotal={source.pager.unfilteredTotal}
    onpage={source.pager.onpage}
    onsize={source.pager.onsize}
    label="Orders pages"
  />
{/if}
