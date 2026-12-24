<script lang="ts">
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableFilterOption,
  } from "@coding_doc/sveltedt";
  import { createConnection } from "@coding_doc/sveltedt/connection";
  import { answerOptions } from "../../lib/answer-options.ts";

  interface Order {
    id: string;
    name: string;
    category: string;
  }

  // The Category filter's choices, those of the last answer that had some; none before the first
  let categories = $state.raw<DataTableFilterOption[]>([]);
  const columns: DataTableColumn<Order>[] = $derived([
    { id: "name", label: "Order", value: ({ row }) => row.name },
    {
      id: "category",
      label: "Category",
      value: ({ row }) => row.category,
      filter: { kind: "categorical", options: categories },
    },
  ]);

  async function send({
    request,
    signal,
  }: {
    request: URLSearchParams;
    signal: AbortSignal;
  }): Promise<unknown> {
    const answer = await fetch(`/answer-options/orders?${request}`, { signal });
    if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
    const body: unknown = await answer.json();
    categories = answerOptions(body, "category") ?? categories;
    return body;
  }

  const connection = createConnection<Order>({
    send,
    columns: [
      { data: "id", name: "id" },
      { data: "name", name: "name", id: "name" },
      { data: "category", name: "category", id: "category" },
    ],
    query: { limit: 5 },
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
