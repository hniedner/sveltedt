<script lang="ts">
  import { onMount } from "svelte";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableQuery,
    DataTableStatus,
  } from "@coding_doc/sveltedt";
  import type { Order } from "../../lib/orders.ts";

  const columns: DataTableColumn<Order>[] = [
    {
      id: "name",
      label: "Order",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
  ];

  // What "Reset table" restores; it keeps the page size
  const initial = { sort: [], filters: {}, search: "", offset: 0 };

  // The query the table and the pager show: set at once by each intent
  let query: Required<DataTableQuery> = $state.raw({ ...initial, limit: 5 });
  // The query of the answer on screen; undefined before the first answer and after a failure
  let answered: Required<DataTableQuery> | undefined;
  let page = $state.raw({ rows: [] as Order[], total: 0, unfilteredTotal: 0 });
  let status: DataTableStatus = $state("loading");
  let busy = $state(false);
  // Where the rows stand among all, for the pager and the table's own words, once an answer has come. The pager then
  // stays, also after a failure, so a press in it keeps focus
  let paged = $state(false);
  const place = $derived(
    paged
      ? {
          offset: query.offset,
          limit: query.limit,
          total: page.total,
          unfilteredTotal: page.unfilteredTotal,
        }
      : null,
  );
  // The request that runs, if one does
  let running: AbortController | undefined;

  // An answer the table and the pager can show: a list of rows with ids and the two counts
  function isPage(answer: unknown): answer is typeof page {
    const { rows, total, unfilteredTotal } = (answer ?? {}) as Partial<
      typeof page
    >;
    return (
      Array.isArray(rows) &&
      rows.every((row) => ["string", "number"].includes(typeof row?.id)) &&
      [total, unfilteredTotal].every(
        (count) => Number.isSafeInteger(count) && Number(count) >= 0,
      )
    );
  }

  // Sets the query and asks the route for its page. A request a later one supersedes, or that is cancelled, is
  // aborted; its answer or its rejection, whenever it comes, changes nothing.
  async function load(next: Required<DataTableQuery>): Promise<void> {
    running?.abort();
    const request = new AbortController();
    running = request;
    query = next;
    // Rows on screen stay while the next page loads; with none, the table shows that it is loading
    if (answered) busy = true;
    else status = "loading";
    try {
      const response = await fetch("/transport/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(next),
        signal: request.signal,
      });
      if (!response.ok)
        throw new Error(`The route answered ${response.status}.`);
      const answer: unknown = await response.json();
      if (request.signal.aborted) return;
      if (!isPage(answer)) throw new Error("The route's answer is no page.");
      // A page past the end, as after a search that left fewer rows or after rows were deleted: ask for the last one
      const last = Math.floor((answer.total - 1) / next.limit) * next.limit;
      if (answer.rows.length === 0 && answer.total > 0 && next.offset > last)
        return await load({ ...next, offset: last });
      page = answer;
      paged = true;
      answered = next;
      status = "ready";
    } catch (error) {
      if (request.signal.aborted) return;
      // A refusal, an answer that is no page or a network error: the table shows its failed state and "Try again"
      console.error(error);
      answered = undefined;
      status = "failed";
    }
    running = undefined;
    busy = false;
  }

  // "Cancel": stop the request; with rows on screen, return to the query they answer, else show the stopped state
  function cancel(): void {
    if (!running) return;
    running.abort();
    running = undefined;
    busy = false;
    if (answered) query = answered;
    else status = "stopped";
  }

  onMount(() => {
    void load(query);
    return () => running?.abort();
  });
</script>

<DataTable
  rows={page.rows}
  {columns}
  getRowId={({ row }) => row.id}
  {status}
  {busy}
  sort={query.sort}
  onsort={(sort) => load({ ...query, sort, offset: 0 })}
  search={query.search}
  onsearch={(search) => load({ ...query, search, offset: 0 })}
  onreset={() => load({ ...initial, limit: query.limit })}
  oncancel={cancel}
  onretry={() => load(query)}
  pageInfo={place}
  caption="Orders"
  regionLabel="Orders"
/>
{#if place}
  <Pagination
    {...place}
    emptyPage={status === "ready" && !busy && page.rows.length === 0}
    onpage={(offset) => load({ ...query, offset })}
    label="Orders pages"
  />
{/if}
