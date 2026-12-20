<script lang="ts">
  import {
    DataTable,
    Pagination,
    type DataTableColumn,
  } from "@coding_doc/sveltedt";
  import {
    createConnection,
    type ConnectionRequest,
  } from "@coding_doc/sveltedt/connection";
  import ranked from "./ranked-answers.json" with { type: "json" };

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
  // The page's transport: a request equal to a recorded one, apart from its draw, gets that recorded answer with its
  // own draw; any other request rejects, so the table shows its failed state and the console its error. The answers
  // are the site's copy of the pinned set's, which ranked-answers.test.ts holds equal to it
  function send({ request }: { request: ConnectionRequest }): Promise<unknown> {
    const body = recorded.get(key(request));
    return body === undefined
      ? Promise.reject(new Error(`No recorded answer: ${key(request)}`))
      : Promise.resolve({ ...body, draw: request.draw });
  }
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
    query: { search: "greek letters", sort: [], limit: 10 },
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
    caption="Items, best match first until sorted"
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
