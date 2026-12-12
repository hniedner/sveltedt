<script lang="ts">
  import {
    DataTable,
    Pagination,
    type DataTableColumn,
  } from "@coding_doc/sveltedt";
  import { createConnection } from "@coding_doc/sveltedt/connection";
  import type { Order } from "./orders.ts";

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
  ];
  // The page's transport (spec/site.md, section 8): the request goes to the site's route in the bracketed form and the
  // parsed body comes back. It rejects on a non-2xx answer, a network failure or a body that is not JSON; a rejection
  // shows the table's failed state and reaches `onerror`, which this page logs to the console.
  // With ?fail the first call rejects before sending anything, so "Try again" can be seen recovering (CPAGE-06)
  let failFirst = new URLSearchParams(location.search).has("fail");
  async function send({
    request,
    signal,
  }: {
    request: URLSearchParams;
    signal: AbortSignal;
  }): Promise<unknown> {
    if (failFirst) {
      failFirst = false;
      throw new Error("The first request fails on purpose (?fail).");
    }
    const answer = await fetch(`/api/orders?${request}`, { signal });
    if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
    return answer.json();
  }
  const connection = createConnection<Order>({
    send,
    columns: [
      { data: "id", name: "id" },
      { data: "name", name: "name", id: "name" },
    ],
    query: { limit: 10 },
    onerror: (error) => console.error(error),
  });
  const getRowId = ({ row }: { row: Order }): string => row.id;
</script>

<main>
  <h1>Orders</h1>
  <DataTable
    rows={connection.table.rows}
    {columns}
    {getRowId}
    sort={connection.table.sort}
    onsort={connection.table.onsort}
    caption="Orders"
    regionLabel="Orders table"
    status={connection.table.status}
    busy={connection.table.busy}
    pageInfo={connection.table.pageInfo}
    oncancel={connection.table.oncancel}
    onretry={connection.table.onretry}
  />
  {#if connection.pager}
    <Pagination
      offset={connection.pager.offset}
      limit={connection.pager.limit}
      total={connection.pager.total}
      unfilteredTotal={connection.pager.unfilteredTotal}
      sizes={[5, 10, 25]}
      onpage={connection.pager.onpage}
      onsize={connection.pager.onsize}
      label="Orders pages"
    />
  {/if}
</main>
