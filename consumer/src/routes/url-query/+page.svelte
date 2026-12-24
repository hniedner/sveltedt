<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createConnection } from "@coding_doc/sveltedt/connection";
  import { format, map, parse } from "../../lib/url-query.ts";
  import type { Order } from "../../lib/orders.ts";
  import type { PageProps } from "./$types";

  const { data }: PageProps = $props();

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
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

  // The helper starts with the address's query and the first page the server loaded for it
  const connection = createConnection<Order>({
    send,
    columns: map,
    query: parse(page.url.searchParams),
    answer: data.answer,
    onerror: (error) => console.error(error),
  });

  // The address to the helper: on Back and Forward, the query of the address reached. After the page's own
  // navigation the query is the helper's own, and an equal query does nothing.
  $effect(() => {
    const query = parse(page.url.searchParams);
    untrack(() => (connection.query = query));
  });

  // The helper to the address, once the page asked for is there: compared as `format` writes them, so an address
  // written otherwise (`+` or `%20`, other keys) is not rewritten while it holds the same query. A search replaces the
  // history entry rather than add one per word, and so does a page that takes the place of one past the last, which
  // Back would only leave again; `reset: false` keeps focus and scroll where they are.
  $effect(() => {
    const { query, table } = connection;
    if (table.busy || table.status === "loading") return;
    untrack(() => {
      const shown = parse(page.url.searchParams);
      const next = format(query);
      if (next === format(shown)) return;
      void goto(next === "" ? page.url.pathname : `?${next}`, {
        reset: false,
        replace:
          query.search !== shown.search ||
          (shown.offset ?? 0) >= (connection.pager?.total ?? Infinity),
      });
    });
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
