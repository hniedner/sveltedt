<script lang="ts">
  // The connection page (CON-15 of spec/package.md): the helper of the packed `./connection` export, with a `send` that
  // answers in the page a hand-written DataTables answer from the fixed list, so no server is needed.
  import { DataTable, Pagination } from "@hniedner/sveltedt";
  import type { DataTableColumn } from "@hniedner/sveltedt";
  import { createConnection } from "@hniedner/sveltedt/connection";
  import { orders } from "../../lib/orders.ts";
  import type { Order } from "../../lib/orders.ts";

  const columns: DataTableColumn<Order>[] = [
    { id: "name", label: "Order", value: ({ row }) => row.name },
  ];
  const connection = createConnection<Order>({
    send: ({ request }) => {
      const start = Number(request.get("start"));
      return Promise.resolve({
        draw: Number(request.get("draw")),
        recordsTotal: orders.length,
        recordsFiltered: orders.length,
        data: orders.slice(start, start + Number(request.get("length"))),
      });
    },
    columns: [
      { data: "id", name: "id" },
      { data: "name", name: "name", id: "name" },
    ],
    query: { limit: 5 },
    onerror: (error) => console.error(error),
  });
</script>

<DataTable
  rows={connection.table.rows}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  status={connection.table.status}
  busy={connection.table.busy}
/>
{#if connection.pager}
  <Pagination
    offset={connection.pager.offset}
    limit={connection.pager.limit}
    total={connection.pager.total}
    unfilteredTotal={connection.pager.unfilteredTotal}
    onpage={connection.pager.onpage}
    onsize={connection.pager.onsize}
    label="Orders pages"
  />
{/if}
