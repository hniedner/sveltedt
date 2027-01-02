<script lang="ts">
  import { untrack } from "svelte";
  import {
    DataTable,
    Pagination,
    type DataTableColumn,
    type DataTableSearchOption,
  } from "@coding_doc/sveltedt";
  import {
    createConnection,
    type ConnectionHeldQuery,
    type ConnectionRequest,
  } from "@coding_doc/sveltedt/connection";
  import ranked from "./ranked-answers.json" with { type: "json" };

  // `semantic`: whether the server has search by meaning, as the page's load would report it (`?semantic=off` says
  // it has none); `delay`: how long, in ms, each answer takes, so a test can cancel one on its way (#1738)
  const props: { semantic: boolean; delay: number } = $props();
  // Read once, at creation, as the helper reads its options
  const { semantic, delay } = untrack(() => ({ ...props }));

  // A row of datatables-backend's `ranked` route: the items of its answer set
  interface Item {
    id: string;
    n: string;
    c: string;
    s: string;
    d: string;
    p: number;
  }
  // The search page of the server guide's ranked-search recipe (#1732), answered by datatables-backend 1.6.0's
  // recorded answers to a ranked list of row keys: "greek letters" is answered by a list, "nothing alike" by an
  // empty one. The rows come in the list's order while the request has no order. The answer set records only the
  // ascending order of the name column, so that column offers only that direction: a second press takes it out of
  // the order.
  const columns: DataTableColumn<Item>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.n,
      sortable: ["asc"],
    },
    { id: "code", label: "Code", value: ({ row }) => row.c },
    { id: "status", label: "Status", value: ({ row }) => row.s },
  ];

  // The same value with every object's keys in one order, so that two requests compare as text whatever order their
  // keys were written in
  const canonical = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(canonical)
      : value !== null && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value)
              .sort(([a], [b]) => (a < b ? -1 : 1))
              .map(([key, inner]) => [key, canonical(inner)]),
          )
        : value;
  const key = (request: object): string =>
    JSON.stringify(canonical({ ...request, draw: 1 }));
  const recorded = new Map(
    ranked.map((answer) => [key(answer.request), answer.body]),
  );
  // The rows the recorded answers hold, for the stand-in search by words below
  const known = [
    ...new Map(
      ranked.flatMap((answer) => answer.body.data).map((row) => [row.id, row]),
    ).values(),
  ];
  // The search by words, a stand-in for the server's: the known rows whose name holds the text, in their order. No
  // recorded answer serves it; the recorded answers prove the search by meaning
  const byWords = (request: ConnectionRequest) => {
    const text = request.search.value.toLowerCase();
    const found = known.filter((row) => row.n.toLowerCase().includes(text));
    // The name is the one column that sorts, and only ascending
    const data = request.order.length
      ? found.toSorted((a, b) => (a.n < b.n ? -1 : 1))
      : found;
    return {
      draw: request.draw,
      recordsTotal: 10,
      recordsFiltered: data.length,
      data,
    };
  };
  // The recipe's parameter: `mode: "meaning"` added to the request by meaning, from the query it was built from
  const withMode = (
    request: ConnectionRequest,
    query: ConnectionHeldQuery,
  ): ConnectionRequest & { mode?: string } =>
    query.searchSettings?.mode === "meaning"
      ? { ...request, mode: "meaning" }
      : request;
  // The page's server, answering what goes on the wire. With search by meaning it reads `mode`: "meaning" is answered
  // from the recorded answers to the request without it, and no mode by the stand-in search by words. Without search
  // by meaning (`?semantic=off`) every request is answered from the recorded ones, as before #1738, so a request with
  // a key the recorded one lacks rejects. A recorded answer goes to a request equal to it apart from its draw, with
  // that draw; any other request rejects, so the table shows its failed state and the console its error. The answers
  // are the site's copy of the pinned set's, which ranked-answers.test.ts holds equal to it
  function answerFor(
    sent: ConnectionRequest & { mode?: string },
  ): object | undefined {
    const { mode, ...plain } = sent;
    // No text is the table as it is (the known rows, as by words): the server's route embeds no empty text
    if (sent.search.value === "" || (semantic && mode === undefined))
      return byWords(sent);
    return recorded.get(key(semantic ? plain : sent));
  }
  function send({
    request,
    signal,
    query,
  }: {
    request: ConnectionRequest;
    signal: AbortSignal;
    query: ConnectionHeldQuery;
  }): Promise<unknown> {
    const sent = withMode(request, query);
    const body = answerFor(sent);
    // Built when it is due, so a rejection is not left unhandled while the answer waits
    const answer = (): Promise<unknown> =>
      body === undefined
        ? Promise.reject(new Error(`No recorded answer: ${key(sent)}`))
        : Promise.resolve({ ...body, draw: request.draw });
    if (delay === 0) return answer();
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(answer()), delay);
      signal.addEventListener("abort", () => clearTimeout(timer));
    });
  }
  // The search option, declared only where the server has search by meaning (the owner's condition, #1738)
  const match: DataTableSearchOption = {
    id: "mode",
    label: "Match",
    // Meaning first: the first choice is the one a query given none, or a value no choice has, reads as
    choices: [
      { value: "meaning", label: "Meaning" },
      { value: "words", label: "Words" },
    ],
  };
  // The map is the one of SvelteDT's request fixtures (CONN-37), whose requests datatables-backend answers
  const connection = createConnection<Item>({
    form: "json",
    send,
    columns: [
      { data: "name", name: "n", id: "name" },
      { data: "code", name: "c", id: "code" },
      { data: "status", name: "s", id: "status" },
      { data: "note", searchable: false, orderable: false },
    ],
    query: {
      search: "greek letters",
      sort: [],
      limit: 10,
    },
    ...(semantic && { searchOptions: [match] }),
    onerror: (error) => console.error(error),
  });
  const getRowId = ({ row }: { row: Item }): string => row.id;
  // A new search text returns to the ranked order: the whole query written at once, the order cleared and the first
  // page, so one request goes out (the helper's own `table.onsearch` keeps the order, as DataTables does)
  const onsearch = (text: string): void => {
    connection.query = {
      ...connection.query,
      search: text,
      sort: [],
      offset: 0,
    };
  };
  // A new mode returns to the ranked order too, in one request (the helper's own `table.onsearchsettings` keeps the
  // order, as a search does)
  const onsearchsettings = (next: Readonly<Record<string, string>>): void => {
    connection.query = {
      ...connection.query,
      searchSettings: next,
      sort: [],
      offset: 0,
    };
  };
  // "Best match first" only while the rows stand in that order: by meaning, a text applied, no order. While a new
  // answer is on its way, the caption keeps the words for the rows still on screen (#1848)
  let said = false;
  const bestFirst = $derived.by(() => {
    if (!connection.table.busy)
      said =
        connection.query.searchSettings?.mode !== "words" &&
        connection.query.search !== "" &&
        connection.query.sort.length === 0;
    return said;
  });
</script>

<main>
  <h1>Ranked search</h1>
  <DataTable
    rows={connection.table.rows}
    {columns}
    {getRowId}
    sort={connection.table.sort}
    onsort={connection.table.onsort}
    search={connection.table.search}
    {onsearch}
    searchOnEnter
    searchOptions={connection.table.searchOptions}
    searchSettings={connection.table.searchSettings}
    {onsearchsettings}
    onreset={connection.table.onreset}
    caption={bestFirst ? "Items, best match first" : "Items"}
    regionLabel="Ranked items table"
    status={connection.table.status}
    busy={connection.table.busy}
    pageInfo={connection.table.pageInfo}
    oncancel={connection.table.oncancel}
    onretry={connection.table.onretry}
  />
  {#if connection.pager}
    <Pagination
      offset={connection.pager.offset}
      limit={connection.pager.limit}
      total={connection.pager.total}
      unfilteredTotal={connection.pager.unfilteredTotal}
      onpage={connection.pager.onpage}
      label="Ranked items pages"
    />
  {/if}
</main>
