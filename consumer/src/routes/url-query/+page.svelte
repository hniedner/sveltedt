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

  // The query of the address as this page last read or wrote it
  let known = untrack(() => format(parse(page.url.searchParams)));

  // The address to the helper: on Back and Forward, the query of the address reached. An address the page wrote itself
  // is known: it can arrive after the reader's next press, which it must not undo.
  $effect(() => {
    const query = parse(page.url.searchParams);
    const text = format(query);
    if (text === known) return;
    known = text;
    untrack(() => (connection.query = query));
  });

  // The helper to the address, once the page asked for is there: compared as `format` writes them, so an address
  // written otherwise (`+` or `%20`, other keys) is not rewritten while it holds the same query; and compared with the
  // address written last, which may still be on its way. A search replaces the history entry rather than add one per
  // word, and so does a page that takes the place of one past the last, which Back would only leave again, and a return
  // to the address still shown; `reset: false` keeps focus and scroll where they are.
  $effect(() => {
    const { query, table } = connection;
    if (table.busy || table.status === "loading") return;
    untrack(() => {
      const shown = parse(page.url.searchParams);
      const next = format(query);
      if (next === known) return;
      known = next;
      void goto(next === "" ? page.url.pathname : `?${next}`, {
        reset: false,
        replace:
          next === format(shown) ||
          query.search !== shown.search ||
          // Only the page differs, and the one shown is past the end
          (next === format({ ...shown, offset: query.offset }) &&
            (shown.offset ?? 0) >= (connection.pager?.total ?? Infinity)),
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
