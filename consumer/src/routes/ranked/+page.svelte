<script lang="ts">
  import { untrack } from "svelte";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableSearchOption,
  } from "@coding_doc/sveltedt";
  import {
    createConnection,
    type ConnectionHeldQuery,
    type ConnectionQuery,
  } from "@coding_doc/sveltedt/connection";
  import { scoreText, type Passage } from "../../lib/passages.ts";

  // What the page's load reports of your server: whether it has search by meaning, read once, at creation, as the
  // helper reads its options
  const { data }: { data: { semantic: boolean } } = $props();
  const semantic = untrack(() => data.semantic);

  const match: DataTableSearchOption = {
    id: "mode",
    label: "Match",
    // The first choice is the starting one, and the one a query given none, or a value no choice has, reads as
    choices: [
      { value: "meaning", label: "Meaning" },
      { value: "words", label: "Words" },
    ],
  };

  const columns: DataTableColumn<Passage>[] = [
    {
      id: "title",
      label: "Title",
      value: ({ row }) => row.title,
      sortable: ["asc"],
    },
    { id: "score", label: "Score", value: ({ row }) => scoreText(row) },
  ];

  // Your server's parameter for the mode, added from the query the request was built from; kept in a module of its
  // own, a server load adds it the same way to the request of `createConnectionRequest`
  function addMode(request: URLSearchParams, query: ConnectionQuery): void {
    if (query.searchSettings?.mode === "meaning")
      request.set("mode", "meaning");
  }

  async function send({
    request,
    signal,
    query,
  }: {
    request: URLSearchParams;
    signal: AbortSignal;
    query: ConnectionHeldQuery;
  }): Promise<unknown> {
    addMode(request, query);
    const answer = await fetch(`/ranked/passages?${request}`, { signal });
    if (!answer.ok) throw new Error(`The route answered ${answer.status}.`);
    return answer.json();
  }

  const connection = createConnection<Passage>({
    send,
    columns: [
      { data: "id", name: "id" },
      { data: "title", name: "title", id: "title" },
    ],
    query: { limit: 10 },
    ...(semantic && { searchOptions: [match] }),
    onerror: (error) => console.error(error),
  });

  // A new search text returns to the best-first order, in one request
  const onsearch = (text: string): void => {
    connection.query = {
      ...connection.query,
      search: text,
      sort: [],
      offset: 0,
    };
  };

  // So does a new mode: its result is another list (settings equal to the current ones send nothing)
  const onsearchsettings = (next: Readonly<Record<string, string>>): void => {
    connection.query = {
      ...connection.query,
      searchSettings: next,
      sort: [],
      offset: 0,
    };
  };

  // The rows stand best first only by meaning, with a text, and with no order. While a new answer is on its way, the
  // caption keeps the words for the rows still on screen
  let said = false;
  const bestFirst = $derived.by(() => {
    if (!connection.table.busy)
      said =
        connection.query.searchSettings?.mode === "meaning" &&
        connection.query.search !== "" &&
        connection.query.sort.length === 0;
    return said;
  });
</script>

<DataTable
  {...connection.table}
  {onsearch}
  {onsearchsettings}
  searchOnEnter
  {columns}
  getRowId={({ row }) => row.id}
  caption={bestFirst ? "Passages, best match first" : "Passages"}
  regionLabel="Passages"
/>
{#if connection.pager}
  <Pagination {...connection.pager} label="Passages pages" />
{/if}
