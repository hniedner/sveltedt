<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { navigating, page } from "$app/state";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createConnection } from "@coding_doc/sveltedt/connection";
  import { format, LIMIT, map, parse } from "../../lib/url-query.ts";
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

  // The address shown. A shallow navigation, as this page makes, leaves `page.url` at the address the page was loaded
  // with
  const address = $derived(page.shallow?.url ?? page.url);
  // Not this page's to read or write: the address of a dialog your application opens over it by a shallow navigation, and
  // any while the reader's own link to another page is loading, which a new address would cancel
  const elsewhere = $derived(
    [address, navigating.to?.url].some(
      (url) => url && url.pathname !== page.url.pathname,
    ),
  );

  // The helper starts with the address's query, and with the first page the server loaded where it is that query's. It is
  // not after Back from another page to an address this page wrote: the server's load ran for `page.url`
  const start = untrack(() =>
    parse((elsewhere ? page.url : address).searchParams),
  );
  const loaded = untrack(
    () => format(parse(page.url.searchParams)) === format(start),
  );
  const connection = createConnection<Order>({
    send,
    columns: map,
    query: start,
    answer: untrack(() => (loaded ? data.answer : undefined)),
    onerror: (error) => console.error(error),
  });

  // The query of the address as this page last read or wrote it
  let known = format(start);

  // The address to the helper: on Back and Forward, the query of the address reached. An address the page wrote itself
  // is known: it can arrive after the reader's next press, which it must not undo.
  $effect(() => {
    if (elsewhere) return;
    const query = parse(address.searchParams);
    const text = format(query);
    if (text === known) return;
    known = text;
    untrack(() => (connection.query = query));
  });

  // The helper to the address, once the page asked for is there: compared as `format` writes them, so an address
  // written otherwise (`+` or `%20`, other keys) is not rewritten while it holds the same query; and compared with the
  // address written last. The navigation is shallow: it changes the address at once and loads nothing, as the helper
  // loads the rows, and it keeps focus and scroll where they are. A search replaces the history entry rather than add
  // one per word, and so does a page that takes the place of one past the last, which Back would only leave again.
  $effect(() => {
    const { query, table } = connection;
    if (elsewhere || table.busy || table.status === "loading") return;
    untrack(() => {
      const shown = parse(address.searchParams);
      const next = format(query);
      if (next === known) return;
      known = next;
      void goto(next === "" ? address.pathname : `?${next}`, {
        shallow: true,
        replace:
          query.search !== shown.search ||
          // Only the page differs, and the one shown is past the end
          (next === format({ ...shown, offset: query.offset }) &&
            (shown.offset ?? 0) >= (connection.pager?.total ?? Infinity)),
      });
    });
  });

  // "Reset table" clears the sort too: the helper's own `onreset` would bring back the one of the address it began with.
  // Where nothing is left to clear it asks again, as after an answer the table cannot show
  function reset(): void {
    if (format(connection.query) === "") connection.reload();
    else connection.query = { limit: LIMIT };
  }
</script>

<DataTable
  {...connection.table}
  onreset={reset}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
/>
{#if connection.pager}
  <Pagination {...connection.pager} label="Orders pages" />
{/if}
