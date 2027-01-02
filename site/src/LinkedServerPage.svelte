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

  // The most ids the table's route takes with a request. How many ids the matches' routes answer is theirs alone
  const MAX_IDS = 256;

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

  // Into the table: the ids its rows are restricted to, or null for all rows. They are sent as this server's
  // key column holds them, as text; for a column of numbers send `nodes.map(Number)`
  const initial: string[] | null = null; // or the one read from the page's address
  let restriction = $state.raw<string[] | null>(initial);
  // The restriction of the rows on screen, which "Cancel" returns to
  let shownWith: string[] | null = initial;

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
    )) as {
      data: ({ id: string | number; name: unknown } | null)[];
      recordsFiltered: number;
    };
    // An answer that reports an error, and brings no rows: the helper reads it, and gives `onerror` its code
    if (!Array.isArray(answer.data)) return answer;
    // More rows than ids: the server did not read `nodes`, so its rows must not be shown as the restricted ones
    if (nodes !== null && answer.recordsFiltered > nodes.length)
      throw new Error("The route did not apply the restriction.");
    // An empty answer for a page past the last one is not shown: the helper asks for the last page
    const again =
      answer.data.length === 0 &&
      answer.recordsFiltered > 0 &&
      answer.recordsFiltered <= Number(request.start);
    if (!signal.aborted && !again) shownWith = nodes;
    // A server's ids can be numbers: from here on they are text, as in the sets. A name that is no text is none
    const data = answer.data.map(
      (row) =>
        row && {
          ...row,
          id: typeof row.id === "number" ? String(row.id) : row.id,
          name: typeof row.name === "string" ? row.name : "",
        },
    );
    return { ...answer, data };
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
  // Two routes answer: one up to the number this view draws unasked, and, once the user has asked for all matches of
  // this text, one with a larger maximum
  let allOf = $state<string | null>(null);
  const all = $derived(allOf === criteriaText);
  // The last answer: the text and the route it was asked with, how many records match and how many there are, and the
  // ids that match, or null when they are more than the route answers
  interface Matches {
    asked: string;
    all: boolean;
    matched: number;
    total: number;
    ids: ReadonlySet<string> | null;
  }
  let matches = $state.raw<Matches | null>(null);
  let matchesFailed = $state(false);
  // The text whose matches were asked for with "Show all" and could not be read
  let allFailed = $state<string | null>(null);
  let follow = $state(false);
  // An answer given before is not one to start from
  function setFollow(next: boolean): void {
    follow = next;
    matches = null;
    matchesFailed = false;
    allFailed = null;
  }
  function readMatches(body: unknown): Omit<Matches, "asked" | "all"> {
    const { nodes, matched, total, error } = body as {
      nodes: (string | number)[] | null;
      matched: number;
      total: number;
      error: string | null;
    };
    if (error !== null) throw new Error("The route reports an error.");
    return { matched, total, ids: nodes && new Set(nodes.map(String)) };
  }
  $effect(() => {
    if (!follow) return;
    const asked = criteriaText;
    const withAll = all;
    const controller = new AbortController();
    const { signal } = controller;
    const request = createConnectionRequest(
      { columns: map, form: "json" },
      {
        ...(JSON.parse(asked) as Pick<DataTableQuery, "filters" | "search">),
        // The routes answer all matches or none, whatever the page
        limit: 1,
      },
    );
    post(
      withAll ? "/api/linked/matches/all" : "/api/linked/matches",
      request,
      signal,
    )
      .then((body) => {
        if (signal.aborted) return;
        matches = { asked, all: withAll, ...readMatches(body) };
        matchesFailed = false;
      })
      .catch((error: unknown) => {
        if (signal.aborted) return;
        console.error(error);
        if (!withAll) matchesFailed = true;
        else {
          // Asks the first route again, whose answer offers "Show all" once more
          allFailed = asked;
          allOf = null;
        }
      });
    return () => controller.abort();
  });
  // What to tell the user, while it is of the present search: nothing when every record matches, as none is left out
  const tooMany = $derived(
    matches?.ids === null &&
      matches.asked === criteriaText &&
      matches.matched !== matches.total
      ? matches
      : null,
  );
  // "Show all" goes away once answered, so it hands its focus on
  let followBox = $state<HTMLInputElement>();
  const showAll = (): void => {
    allOf = criteriaText;
    allFailed = null;
    followBox?.focus();
  };
  const inViewNow = $derived.by(() => {
    const ids = matches?.ids;
    return ids ? records.filter((record) => ids.has(record.id)) : records;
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
  <span role="status" aria-label="Rows">
    {restriction === null
      ? "All records."
      : `Only the ${restriction.length} records selected before.`}
    {refused}
  </span>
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

  <section aria-label="Second view">
    <label>
      <input
        type="checkbox"
        bind:this={followBox}
        checked={follow}
        onchange={(event) => setFollow(event.currentTarget.checked)}
      />
      Follow the table's search and filters
    </label>
    <p role="status" aria-label="Second view">
      {#if matchesFailed}
        The table's matches could not be read; this view stays as it was.
      {:else if tooMany !== null}
        {tooMany.matched} records match, too many to show{tooMany.all
          ? ""
          : " unasked"}: this view is not narrowed.
        {#if allFailed === criteriaText}
          All of them could not be read.
        {/if}
      {/if}
    </p>
    {#if tooMany !== null && !tooMany.all}
      <button type="button" onclick={showAll}>
        Show all {tooMany.matched}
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
