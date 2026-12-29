<script lang="ts">
  import { untrack } from "svelte";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createConnection } from "@coding_doc/sveltedt/connection";
  import { map, query } from "../../lib/first-page.ts";
  import type { Order } from "../../lib/orders.ts";
  import type { PageProps } from "./$types";

  const { data }: PageProps = $props();

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      filter: { kind: "text" },
    },
  ];

  async function send({
    request,
    signal,
  }: {
    request: URLSearchParams;
    signal: AbortSignal;
  }): Promise<unknown> {
    const answer = await fetch(`/connection/orders?${request}`, { signal });
    if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
    return answer.json();
  }

  // The server's answer is shown from the start, in the server's HTML too, and no request goes out on mount; the
  // first one, on a page or a filter change, sends draw 2. The helper reads `query` and `answer` once, at creation.
  const connection = createConnection<Order>({
    send,
    columns: map,
    query,
    answer: untrack(() => data.answer),
    onerror: (error) => console.error(error),
  });
</script>

<DataTable
  {...connection.table}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
/>
{#if connection.pager}
  <Pagination {...connection.pager} label="Orders pages" />
{/if}
