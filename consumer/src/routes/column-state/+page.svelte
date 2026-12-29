<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableColumnState,
  } from "@coding_doc/sveltedt";
  import { createConnection } from "@coding_doc/sveltedt/connection";
  import { saver } from "../../lib/column-state.ts";
  import { map, query } from "../../lib/first-page.ts";
  import type { Order } from "../../lib/orders.ts";
  import type { PageProps } from "./$types";

  const { data }: PageProps = $props();

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
    { id: "code", label: "Code", value: ({ row }) => row.id },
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

  const connection = createConnection<Order>({
    send,
    columns: map,
    query,
    answer: untrack(() => data.answer),
    onerror: (error) => console.error(error),
  });

  // The state the server loaded, then each change the user makes: shown at once, then saved
  let columnState = $state.raw<DataTableColumnState>(
    untrack(() => data.columnState),
  );
  const { save, stop } = saver();
  onDestroy(stop);
  function oncolumnstate(next: DataTableColumnState): void {
    columnState = next;
    save(next);
  }
</script>

<DataTable
  {...connection.table}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  {columnState}
  {oncolumnstate}
/>
{#if connection.pager}
  <Pagination {...connection.pager} label="Orders pages" />
{/if}
