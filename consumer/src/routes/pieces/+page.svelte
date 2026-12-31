<script lang="ts">
  import { onMount } from "svelte";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type { DataTableColumn } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import type { LocalSource } from "@coding_doc/sveltedt/local";
  import type { Order } from "../../lib/orders.ts";
  import { Pieces, type Piece } from "../../lib/pieces.svelte.ts";

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
  ];

  async function next(
    from: number,
    signal: AbortSignal,
  ): Promise<Piece<Order>> {
    const answer = await fetch(`/pieces/orders?from=${from}`, { signal });
    if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
    return answer.json();
  }

  const pieces = new Pieces<Order>(next, () => source.query.sort.length > 0);
  const source: LocalSource<Order> = createLocalSource<Order>({
    rows: () => pieces.shown,
    columns: { name: {} },
    tableColumns: columns,
    locale: "en",
    query: { limit: 5 },
  });
  onMount(() => {
    void pieces.read();
    return () => pieces.stop();
  });

  const loaded = $derived(
    `${pieces.shown.length} of ${pieces.total} orders loaded`,
  );
  // Read out once, at the end or at a failure, and not for each piece
  const news = $derived(
    pieces.state === "done"
      ? `All ${pieces.total} orders are loaded.`
      : pieces.state === "failed"
        ? `Loading stopped, ${loaded}.`
        : "",
  );
  // A pressed button goes, so focus moves to the line it stood in
  let line: HTMLElement;
  const press = (act: () => void) => () => {
    line.focus();
    act();
  };
</script>

<p bind:this={line} tabindex="-1">
  {#if pieces.shown.length > 0 && pieces.state !== "done"}
    {loaded}
    {#if pieces.waiting > 0}
      <button type="button" onclick={press(() => pieces.show())}>
        Show {pieces.waiting} more
      </button>
    {/if}
    {#if pieces.state === "failed"}
      <button type="button" onclick={press(() => void pieces.read())}>
        Load the rest
      </button>
    {/if}
  {/if}
</p>
<p role="status">{news}</p>
<DataTable
  {...source.table}
  {columns}
  getRowId={({ row }) => row.id}
  caption="Orders"
  regionLabel="Orders"
  status={pieces.shown.length > 0 || pieces.state === "done"
    ? source.table.status
    : pieces.state === "failed"
      ? "failed"
      : "loading"}
  onretry={() => void pieces.read()}
  messages={pieces.state === "done"
    ? {}
    : { noMatch: `No match in the ${loaded} so far.` }}
/>
{#if pieces.shown.length > 0 && source.pager}
  <Pagination {...source.pager} label="Orders pages" />
{/if}
