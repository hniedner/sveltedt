<script lang="ts">
  import { onMount } from "svelte";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import type { Order } from "../../lib/orders.ts";

  const columns: DataTableColumn<Order>[] = [
    { id: "name", label: "Order", value: ({ row }) => row.name },
  ];

  let orders = $state.raw<Order[]>([]);
  let fetched = $state<"loading" | "failed" | "done">("loading");
  onMount(() => {
    fetch("/orders.json")
      .then((answer) => {
        if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
        return answer.json();
      })
      .then((rows: Order[]) => {
        orders = rows;
        fetched = "done";
      })
      .catch((error: unknown) => {
        console.error(error);
        fetched = "failed";
      });
  });

  const source = createLocalSource<Order>({
    rows: () => orders,
    columns: { name: {} },
    locale: "en",
    query: { limit: 5 },
  });
</script>

<DataTable
  {...source.table}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  status={fetched === "done" ? source.table.status : fetched}
/>
{#if fetched === "done" && source.pager}
  <Pagination {...source.pager} label="Orders pages" />
{/if}
