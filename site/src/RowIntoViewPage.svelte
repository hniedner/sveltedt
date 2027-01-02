<script lang="ts">
  import { tick } from "svelte";
  import {
    DataTable,
    Pagination,
    type DataTableColumn,
  } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import { createLocalQuery } from "@coding_doc/sveltedt/query";
  import { records, type LinkedRecord } from "./linked-records.ts";

  const columns: DataTableColumn<LinkedRecord>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      cell: nameCell,
      sortable: ["asc", "desc"],
      filter: { kind: "text" },
    },
    { id: "kind", label: "Kind", value: ({ row }) => row.kind },
  ];
  // What the source and the page's own look-up share, so that both find the same rows in the same order
  const reading = {
    columns: { name: {}, kind: {} },
    tableColumns: columns,
    locale: "en",
  };

  // The second view draws all the records. The table's rows are read on, as a long list is, so a record can be chosen
  // whose row is not there yet
  let read = $state(200);
  const rows = $derived(records.slice(0, read));
  const source = createLocalSource<LinkedRecord>({
    ...reading,
    rows: () => rows,
    query: { limit: 50 },
  });

  // The record chosen in either view, marked in both
  let chosen = $state<LinkedRecord | null>(null);

  // All the rows the table's search and filters leave, in its order. Worked out only while a record is chosen, and the
  // `$derived` values keep a turn of the page from asking again
  const sort = $derived(source.query.sort);
  const filters = $derived(source.query.filters);
  const search = $derived(source.query.search);
  const failed = $derived(source.table.status === "failed");
  const ask = $derived(createLocalQuery({ ...reading, rows }));
  const order = $derived(
    ask({ sort, filters, search, limit: Math.max(1, rows.length) }).rows,
  );

  // Where the chosen record's row is: its index in that order, or why it has none
  const place = $derived.by(() => {
    if (chosen === null) return null;
    if (failed) return "failed";
    const { id } = chosen;
    const index = order.findIndex((row) => row.id === id);
    if (index !== -1) return index;
    return rows.some((row) => row.id === id) ? "hidden" : "unread";
  });
  const onPage = $derived.by(() => {
    const { offset, limit } = source.query;
    return (
      typeof place === "number" && place >= offset && place < offset + limit
    );
  });

  // Each view's element of a record, found by its id
  const rowName = (id: string): string => `row-${id}`;
  const markName = (id: string): string => `mark-${id}`;

  // Chosen in the second view: the table goes to the row. Focus stays on the mark the user pressed
  async function chooseMark(record: LinkedRecord): Promise<void> {
    chosen = record;
    await showRow(record.id);
  }

  // Chosen in the table: the second view scrolls to the mark, if it is not in sight
  function chooseRow(record: LinkedRecord): void {
    chosen = record;
    scrollToMark(record.id);
  }

  let marks: HTMLElement;
  function scrollToMark(id: string): void {
    const mark = document.getElementById(markName(id));
    if (mark) scrollInside(marks, mark, 0);
  }

  // Scrolls the box, and nothing around it, by the shortest way to an element in it; not at all where the element is in
  // sight. `scrollIntoView` would move the page too, away from what the user pressed. `covered` is the height of what
  // sticks to the box's top
  function scrollInside(box: Element, element: Element, covered: number): void {
    const start = box.getBoundingClientRect().top + box.clientTop;
    const { top, bottom } = element.getBoundingClientRect();
    const above = top - start - covered;
    const below = bottom - start - box.clientHeight;
    if (above < 0) box.scrollBy({ top: above });
    else if (below > 0) box.scrollBy({ top: Math.min(above, below) });
  }

  // Turns to the page that holds the row, then scrolls. A row without a place changes nothing: the page says why
  async function showRow(id: string): Promise<void> {
    if (typeof place !== "number") return;
    const { limit } = source.query;
    if (!onPage)
      source.query = { ...source.query, offset: place - (place % limit) };
    // First the new rows, then the frame in which the table takes its pane back to the top: a scroll before it is undone
    await tick();
    scrollToRow(id);
  }

  let frame = 0;
  function scrollToRow(id: string): void {
    cancelAnimationFrame(frame);
    // Of more than 250 new rows the later ones are drawn some frames after the first
    let left = 120;
    const look = (): void => {
      const row = document.getElementById(rowName(id))?.closest("tr");
      if (!row) {
        if (left-- > 0) frame = requestAnimationFrame(look);
        return;
      }
      const pane = row.closest(".sdt-region");
      const head = row.closest("table")?.tHead;
      if (pane) scrollInside(pane, row, head?.offsetHeight ?? 0);
    };
    frame = requestAnimationFrame(look);
  }

  // The button goes once it is pressed, so focus goes back to the record's mark
  async function showChosen(clear: boolean): Promise<void> {
    if (chosen === null) return;
    const { id } = chosen;
    if (clear)
      source.query = { ...source.query, search: "", filters: {}, offset: 0 };
    document.getElementById(markName(id))?.focus({ preventScroll: true });
    scrollToMark(id);
    await showRow(id);
  }
</script>

{#snippet nameCell({ row }: { readonly row: LinkedRecord })}
  <button
    type="button"
    id={rowName(row.id)}
    aria-current={chosen?.id === row.id}
    onclick={() => chooseRow(row)}
  >
    {row.name}
  </button>
{/snippet}

<main class="row-into-view">
  <h1>A row brought into view</h1>
  <div class="views">
    <div class="table">
      <DataTable
        {...source.table}
        {columns}
        getRowId={({ row }: { readonly row: LinkedRecord }) => row.id}
        caption="Records"
        regionLabel="Records, scrollable"
        stickyHeader="region"
        rowClass={({ row }: { readonly row: LinkedRecord }) =>
          row.id === chosen?.id ? "chosen" : ""}
      />
      {#if source.pager}
        <Pagination {...source.pager} label="Records pages" />
      {/if}
      <!-- It stays once all is read, as focus is on it -->
      <button
        type="button"
        aria-disabled={read === records.length}
        onclick={() => (read = records.length)}
      >
        {read < records.length ? "Read the other rows" : "All rows are read"}
      </button>
    </div>

    <section aria-label="Second view">
      <p role="status">
        {#if chosen === null}
          Choose a record in either view.
        {:else if place === "hidden"}
          {chosen.name} is in the table, but its search or filters hide it.
        {:else if place === "unread"}
          {chosen.name} is not among the rows read so far.
        {:else if place === "failed"}
          {chosen.name} could not be looked up: the table shows no rows.
        {:else if place !== null}
          {chosen.name} is row {place + 1} of {order.length} in the table{onPage
            ? "."
            : ", on another page."}
        {/if}
      </p>
      {#if place === "hidden"}
        <button type="button" onclick={() => showChosen(true)}>
          Clear search and filters, and show it
        </button>
      {:else if typeof place === "number" && !onPage}
        <button type="button" onclick={() => showChosen(false)}>
          Show it in the table
        </button>
      {/if}
      <div class="marks" bind:this={marks}>
        {#each records as record (record.id)}
          <button
            type="button"
            id={markName(record.id)}
            aria-current={chosen?.id === record.id}
            onclick={() => chooseMark(record)}
          >
            {record.name}
          </button>
        {/each}
      </div>
    </section>
  </div>
</main>
