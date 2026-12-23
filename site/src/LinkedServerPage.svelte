<script lang="ts">
  import {
    DataTable,
    Pagination,
    type DataTableColumn,
    type DataTableSelection,
    type DataTableQuery,
  } from "@coding_doc/sveltedt";
  import {
    createConnection,
    createConnectionRequest,
    type ConnectionColumn,
    type ConnectionRequest,
  } from "@coding_doc/sveltedt/connection";
  import LinkedView from "./LinkedView.svelte";
  import {
    isSelectable,
    records,
    type LinkedRecord,
  } from "./linked-records.ts";
  import { linkedSelection } from "./linked-selection.svelte.ts";

  // What the routes hold: the most ids the table's takes with a request, and the most the matches' answers
  const MAX_IDS = 256;
  const MAX_MATCHES = 1000;
  // The most records the second view takes from the table without being asked: this page's own number, not a limit of
  // the table. As a user's setting it would be a `$state` here
  const SOFT_CAP = 100;

  const columns: DataTableColumn<LinkedRecord>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
      filter: { kind: "text" },
    },
    { id: "kind", label: "Kind", value: ({ row }) => row.kind },
  ];
  const map: ConnectionColumn[] = [
    { data: "name", id: "name" },
    { data: "kind", id: "kind" },
  ];

  async function post(
    path: string,
    body: object,
    signal: AbortSignal,
  ): Promise<unknown> {
    const answer = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!answer.ok) throw new Error(`${path} answered ${answer.status}.`);
    return answer.json();
  }

  // Into the table: the ids its rows are restricted to, or null for all rows
  let restriction = $state.raw<string[] | null>(null);
  // The restriction of the rows on screen, which "Cancel" returns to
  let shownWith: string[] | null = null;

  async function send({
    request,
    signal,
  }: {
    request: ConnectionRequest;
    signal: AbortSignal;
  }): Promise<unknown> {
    const nodes = restriction;
    const answer = (await post(
      "/api/linked/table",
      nodes === null ? request : { ...request, nodes },
      signal,
    )) as { recordsFiltered: number };
    // More rows than ids: the server did not read `nodes`, so its rows must not be shown as the restricted ones
    if (nodes !== null && answer.recordsFiltered > nodes.length)
      throw new Error("The route did not apply the restriction.");
    if (!signal.aborted) shownWith = nodes;
    return answer;
  }
  const connection = createConnection<LinkedRecord>({
    form: "json",
    send,
    columns: map,
    query: { limit: 10 },
    onerror: (error) => console.error(error),
  });

  let refused = $state("");
  // One request, for the first page: a search intent always loads, also with the text it has, and aborts the request
  // that runs
  function restrict(next: string[] | null): void {
    refused =
      next !== null && next.length > MAX_IDS
        ? `${next.length} records are selected, more than the ${MAX_IDS} the table takes: not restricted.`
        : "";
    if (refused !== "") return;
    restriction = next;
    connection.table.onsearch(connection.query.search);
  }
  // With rows on screen, "Cancel" returns to the query they answer, and here to their restriction too
  function cancel(): void {
    const returns = connection.table.busy;
    connection.table.oncancel();
    if (returns) restriction = shownWith;
  }

  // Out of the table: the ids of all rows its search and filters match, without `nodes`. The text changes only when
  // the search or a filter does, so a page or a sort press asks nothing
  const criteriaText = $derived(
    JSON.stringify({
      filters: connection.query.filters,
      search: connection.query.search,
    }),
  );
  // Above the soft cap this view is not narrowed, until the user asks for all of these matches
  let allOf = $state<string | null>(null);
  const cap = $derived(allOf === criteriaText ? MAX_MATCHES : SOFT_CAP);
  interface Matches {
    nodes: string[];
    matched: number;
    error?: string | null;
  }
  let matches = $state.raw<Matches | null>(null);
  let matchesFailed = $state(false);
  let follow = $state(false);
  $effect(() => {
    if (!follow) return;
    const asked = JSON.parse(criteriaText) as Pick<
      DataTableQuery,
      "filters" | "search"
    >;
    const controller = new AbortController();
    const { signal } = controller;
    post(
      "/api/linked/matches",
      createConnectionRequest(
        { columns: map, form: "json" },
        { ...asked, limit: cap },
      ),
      signal,
    ).then(
      (body) => {
        if (signal.aborted) return;
        const answer = body as Matches;
        matchesFailed = !!answer.error;
        if (!answer.error) matches = answer;
      },
      (error: unknown) => {
        if (signal.aborted) return;
        console.error(error);
        matchesFailed = true;
      },
    );
    return () => controller.abort();
  });
  const tooMany = $derived(
    follow &&
      matches !== null &&
      matches.matched > Math.min(cap, matches.nodes.length),
  );
  // "Show all" goes away once answered, so it hands its focus on
  let followBox = $state<HTMLInputElement>();
  const showAll = (): void => {
    allOf = criteriaText;
    followBox?.focus();
  };
  const inViewNow = $derived.by(() => {
    if (!follow || matches === null || tooMany) return records;
    const ids = new Set(matches.nodes);
    return records.filter((record) => ids.has(record.id));
  });

  const selection = linkedSelection({
    page: () => connection.table.rows.map((row) => row.id),
    isSelectable,
  });
  const boxes: DataTableSelection<LinkedRecord> = {
    isSelected: ({ row }) => selection.ids.has(row.id),
    isSelectable: ({ row }) => isSelectable(row.id),
    name: ({ row }) => `Select ${row.name}`,
  };
  const getRowId = ({ row }: { row: LinkedRecord }): string => row.id;
  let inTable = $state<string | null>(null);
  let inView = $state<string | null>(null);
</script>

{#snippet criteria()}
  <button type="button" onclick={() => restrict([...selection.ids])}>
    Only the selected
  </button>
  <button type="button" onclick={() => restrict(null)}>All rows</button>
{/snippet}

<main>
  <h1>Linked views, rows from a server</h1>
  <DataTable
    {...connection.table}
    oncancel={cancel}
    {columns}
    {getRowId}
    caption="Records"
    regionLabel="Records table"
    {criteria}
    selection={boxes}
    onselectrow={selection.onselectrow}
    onselectpage={selection.onselectpage}
    onpointrow={(id: string | number | null) =>
      (inTable = id === null ? null : String(id))}
    pointedRow={inView}
  />
  {#if connection.pager}
    <Pagination {...connection.pager} label="Records pages" />
  {/if}
  <p role="status" aria-label="Rows">
    {restriction === null
      ? "All records."
      : `Only the ${restriction.length} records selected before.`}
    {refused}
  </p>

  <section aria-label="Second view">
    <label>
      <input
        type="checkbox"
        bind:this={followBox}
        checked={follow}
        onchange={(event) => (follow = event.currentTarget.checked)}
      />
      Follow the table's search and filters
    </label>
    <p role="status" aria-label="Second view">
      {#if follow && matchesFailed}
        The table's matches could not be read; this view stays as it was.
      {:else if tooMany}
        {matches?.matched} records match, too many to show unasked: this view is not
        narrowed.
      {/if}
    </p>
    {#if tooMany && matches !== null && matches.matched <= MAX_MATCHES}
      <button type="button" onclick={showAll}>
        Show all {matches.matched}
      </button>
    {/if}
    <LinkedView
      records={inViewNow}
      selected={selection.ids}
      {isSelectable}
      pointed={inTable}
      onselect={selection.select}
      onpoint={(id: string | null) => (inView = id)}
    />
  </section>
</main>
