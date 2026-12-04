<script lang="ts">
  // CON-17 of spec/package.md: a table rendered on the server with `status` loading, or with ?busy a ready table of the
  // list page's orders with `busy` true; neither ever settles, so the test reads it before and after hydration
  import { page } from "$app/state";
  import { DataTable } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { orders } from "../../lib/orders.ts";
  import type { Order } from "../../lib/orders.ts";

  const busy = page.url.searchParams.has("busy");
  const columns: DataTableColumn<Order>[] = [
    { id: "name", label: "Order", value: ({ row }) => row.name },
  ];
</script>

<DataTable
  rows={busy ? orders : []}
  {columns}
  getRowId={({ row }) => row.id}
  status={busy ? "ready" : "loading"}
  {busy}
  caption="Orders"
  regionLabel="Orders"
/>
