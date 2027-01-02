<script lang="ts">
  import {
    DataTable,
    Pagination,
    type DataTableColumn,
    type DataTableSelection,
  } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import { createLocalQuery } from "@coding_doc/sveltedt/query";
  import LinkedView from "./LinkedView.svelte";
  import {
    isSelectable,
    records,
    type LinkedRecord,
  } from "./linked-records.ts";
  import { linkedSelection } from "./linked-selection.svelte.ts";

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
    { id: "find", label: "Second view", cell: findCell },
  ];
  // What the source and the page's own queries share, so that all of them match the same rows
  const reading = {
    columns: { name: {}, kind: {} },
    tableColumns: columns,
    locale: "en",
  };

  // 1. Selected: one set, written by both views
  const selection = linkedSelection({
    page: () => source.table.rows.map((row) => row.id),
    isSelectable,
  });
  const boxes: DataTableSelection<LinkedRecord> = {
    isSelected: ({ row }) => selection.ids.has(row.id),
    isSelectable: ({ row }) => isSelectable(row.id),
    name: ({ row }) => `Select ${row.name}`,
  };
  const getRowId = ({ row }: { row: LinkedRecord }): string => row.id;

  // 2. Pointed: each view's own, handed to the other, so neither ever gets its own call back
  let inTable = $state<string | null>(null);
  let inView = $state<string | null>(null);

  // 3. Restriction, into the table: the rows it is given. It reads the second view's own choice (`kind`), never the
  // records that view shows
  let rowsShown = $state<"all" | "selected" | "view">("all");
  let kind = $state("");
  const ofKind = $derived(
    records.filter((record) => kind === "" || record.kind === kind),
  );
  const rows = $derived.by(() => {
    if (rowsShown === "selected")
      return records.filter((record) => selection.ids.has(record.id));
    return rowsShown === "view" ? ofKind : records;
  });
  const source = createLocalSource<LinkedRecord>({
    ...reading,
    rows: () => rows,
    query: { limit: 10 },
  });

  // Restriction, out of the table: what its search and filters match among all records, not among `rows`. The two
  // `$derived` keep a page or a sort press from asking again. Above the soft cap this view is not narrowed, until the
  // user asks for all of these matches
  let follow = $state(false);
  const filters = $derived(source.query.filters);
  const search = $derived(source.query.search);
  const criteriaText = $derived(JSON.stringify({ filters, search }));
  let allOf = $state<string | null>(null);
  // At least 1, the smallest limit a query takes, for a list that is empty
  const cap = $derived(
    allOf === criteriaText ? Math.max(1, records.length) : SOFT_CAP,
  );
  const ask = $derived(createLocalQuery({ ...reading, rows: records }));
  // A search or filter that cannot be done the table says itself: then nothing is narrowed
  const failed = $derived(source.table.status === "failed");
  const matches = $derived(
    failed
      ? { rows: [], total: records.length }
      : ask({ filters, search, limit: cap }),
  );
  const tooMany = $derived(
    follow &&
      matches.total > matches.rows.length &&
      matches.total < records.length,
  );
  // "Show all" goes away once pressed, so it hands its focus on
  let followBox = $state<HTMLInputElement>();
  const showAll = (): void => {
    allOf = criteriaText;
    followBox?.focus();
  };
  const inViewNow = $derived.by(() => {
    if (!follow || matches.total > matches.rows.length) return ofKind;
    const ids = new Set(matches.rows.map((row) => row.id));
    return ofKind.filter((record) => ids.has(record.id));
  });

  // The two buttons that bring a record into view, each pressed by the user. "Find", in the table's own cell
  let secondView: { find: (id: string) => boolean };
  let missing = $state("");
  function find(id: string): void {
    missing = secondView.find(id)
      ? ""
      : "The second view does not show this record.";
  }
  // "Show in the table": the page that holds the record, among the rows the table shows now
  function reveal(id: string): void {
    if (failed) {
      missing = "Not found: the table had no rows.";
      return;
    }
    const { limit } = source.query;
    const shown = createLocalQuery({ ...reading, rows })({
      ...source.query,
      offset: 0,
      limit: records.length,
    });
    const at = shown.rows.findIndex((row) => row.id === id);
    missing = at === -1 ? "The table's rows do not hold this record." : "";
    if (at !== -1)
      source.query = { ...source.query, offset: at - (at % limit) };
  }
</script>

{#snippet findCell({ row }: { readonly row: LinkedRecord })}
  <button type="button" onclick={() => find(row.id)}>Find {row.name}</button>
{/snippet}

{#snippet criteria()}
  <label>
    Rows
    <select
      value={rowsShown}
      onchange={(event) =>
        (rowsShown = event.currentTarget.value as typeof rowsShown)}
    >
      <option value="all">All</option>
      <option value="selected">Selected</option>
      <option value="view">Of the second view's kind</option>
    </select>
  </label>
{/snippet}

<main>
  <h1>Linked views, rows in the browser</h1>
  <DataTable
    {...source.table}
    {columns}
    {getRowId}
    caption="Records"
    regionLabel="Records table"
    {criteria}
    messages={{ empty: "No record to show: choose other rows." }}
    selection={boxes}
    onselectrow={selection.onselectrow}
    onselectpage={selection.onselectpage}
    onpointrow={(id: string | number | null) =>
      (inTable = id === null ? null : String(id))}
    pointedRow={inView}
  />
  {#if source.pager}
    <Pagination {...source.pager} label="Records pages" />
  {/if}
  <p role="status" aria-label="Rows">
    {rowsShown === "all"
      ? `All ${records.length} records.`
      : `Only ${rows.length} of ${records.length} records.`}
  </p>

  <section aria-label="Second view">
    <label>
      Kind
      <select
        value={kind}
        onchange={(event) => (kind = event.currentTarget.value)}
      >
        <option value="">All</option>
        <option value="city">City</option>
        <option value="river">River</option>
        <option value="lake">Lake</option>
      </select>
    </label>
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
      {#if tooMany}
        {matches.total} records of all kinds match, too many to show unasked: this
        view is not narrowed.
      {/if}
      {missing}
    </p>
    {#if tooMany}
      <button type="button" onclick={showAll}>Show all matches</button>
    {/if}
    <LinkedView
      bind:this={secondView}
      records={inViewNow}
      selected={selection.ids}
      {isSelectable}
      pointed={inTable}
      onselect={selection.select}
      onpoint={(id: string | null) => (inView = id)}
      onreveal={reveal}
    />
  </section>
</main>
