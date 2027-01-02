# Link the table with a second view

An application often shows the same records twice: in the table and in a map, a chart or a graph. This guide couples the
two in both directions: what the user selects, points at or narrows in one shows in the other. The table imports no
second view and knows none. The application holds the shared state, and each view is given it and reports to it.

Install the package and import its stylesheet as [the README's quick start](../../README.md#quick-start) shows. The
code below is that of two pages of the test site, `/linked-local.html` and `/linked-server.html`, proved in Chromium,
Firefox and WebKit. Their second view is a plain list, where yours draws.
For a graph there is [SvelteKG](https://github.com/hniedner/sveltekg), a package of its own.

## Three channels

Keep these three apart; none stands in for another.

1. **Selected**: a set of record ids, which lasts. Ids of rows on other pages stay in the set, so a selection made in
   the second view marks its rows on whichever page they are.
2. **Pointed**: one record or none, which passes. The table reports it through `onpointrow` and draws it through
   `pointedRow`. It is about the rows on the page only, and a touch screen has none: let nothing depend on it.
3. **Restriction**: which records a view shows. It is about all matching records, never the page alone.

Rules that hold for all three:

- **Ids are compared as text**, `String(getRowId({ row }))`. Where your source gives numbers, turn them into text
  once, as the rows arrive (`send` in the second page below does): a set that holds "7" does not hold 7. A record's id
  must stay the same between requests and be unique among records of its kind; where a database can give an internal
  id out again, use a key of your own.
- **One set for each kind of record.** A table of places and a table of routes never share a set: a place and a route
  can have the same id.
- **Which marks of the second view stand for a record is yours to know**: one, several or none. An id the table does
  not hold is ignored.
- **Nothing moves by itself.** A selection or a pointed record set from outside turns no page and scrolls nothing.
  "Show in the table", "find in the second view" and "fit to the selection" are buttons the user presses.
- **Each view hands over only the result of its own choice**, before anything it was narrowed to by the other. If each
  handed over what it shows, the two could only shrink: clear the table's search, and the second view, still narrowed
  to the old matches, would hold the table to them.
- **All of this belongs to one user.** The snippets write a record's name as it is: records whose fields can hold any
  JSON go through [`plainRows`](connect-a-server.md#the-first-page-from-the-server) first. If the user can change
  while the page stays, as with a sign-in form on it, [load the page
  afresh](own-server.md#when-the-user-changes-on-an-open-page), or the next one finds the selection, the restriction
  and the search of the one before.
- **No call may go round in a circle.** `onpointrow` tells the row of the mouse or of the keyboard, whichever moved
  last (before 1.4.1 the mouse always came first), and is called not only on the user's move but also when rows move
  under a resting mouse that moved last. The pages keep what each view points at in a variable of its own and hand it
  only to the other view. If yours share one variable, compare before you write.

## The second view of these pages

It draws the records it is given, marks the selected and the pointed one, and reports to the page. An entry that goes
away under a resting pointer sends no event of its own, so the view reports that nothing is pointed at any more:

<!-- quick start: site/src/LinkedView.svelte -->

```svelte
<script lang="ts">
  // The second view of the linked views' pages: a plain list, where your application has its graph, map or chart. It
  // draws the records it is given, marks the selected ones and the one pointed at in the table, and reports what the
  // user selects and points at here. It knows no table
  interface Props {
    records: readonly { id: string; name: string }[];
    selected: ReadonlySet<string>;
    isSelectable: (id: string) => boolean;
    pointed: string | null;
    onselect: (ids: string[], selected: boolean) => void;
    onpoint: (id: string | null) => void;
    onreveal?: (id: string) => void;
  }
  const {
    records,
    selected,
    isSelectable,
    pointed,
    onselect,
    onpoint,
    onreveal,
  }: Props = $props();

  // The record pointed at here. An entry that goes away under a resting pointer sends no event, so the view looks
  let at: string | null = null;
  function point(id: string | null): void {
    at = id;
    onpoint(id);
  }
  $effect(() => {
    const held = records.some((record) => record.id === at);
    if (at !== null && !held) point(null);
  });

  // For "Find in the second view": moves the focus to the entry, which scrolls it into view; false when there is none
  let list: HTMLUListElement;
  export function find(id: string): boolean {
    const index = records.findIndex((record) => record.id === id);
    const entry = list.children[index];
    if (!(entry instanceof HTMLElement)) return false;
    entry.focus();
    return true;
  }
</script>

<button
  type="button"
  onclick={() =>
    onselect(
      records.map((record) => record.id),
      true,
    )}
>
  Select all shown
</button>
<button type="button" onclick={() => onselect([...selected], false)}>
  Select none
</button>
<ul class="linked-view" aria-label="Second view" bind:this={list}>
  {#each records as { id, name } (id)}
    <li
      tabindex="-1"
      class={{ pointed: id === pointed }}
      onpointerenter={(event) => {
        if (event.pointerType !== "touch") point(id);
      }}
      onpointerleave={() => point(null)}
      onfocusin={() => point(id)}
      onfocusout={() => point(null)}
    >
      <label>
        <input
          type="checkbox"
          checked={selected.has(id)}
          disabled={!isSelectable(id)}
          onchange={(event) => onselect([id], event.currentTarget.checked)}
        />
        {name}
      </label>
      {#if onreveal}
        <button type="button" onclick={() => onreveal(id)}>
          Show {name} in the table
        </button>
      {/if}
    </li>
  {/each}
</ul>
```

## Selection, shared

One `SvelteSet`, written by both views. A range (Shift and a press) and "select page" work on the rows of the page:

<!-- quick start: site/src/linked-selection.svelte.ts -->

```ts
// One selection for the table and a second view of the same records: a set of record ids, compared as text, which the
// application holds. Ids of rows on other pages stay in the set
import { SvelteSet } from "svelte/reactivity";
import type { DataTableSelectRowEvent } from "@coding_doc/sveltedt";

export function linkedSelection(options: {
  // The ids of the rows on the table's page, in the order shown: what a range and "select page" work on
  page: () => string[];
  // Whether either view may select the record
  isSelectable: (id: string) => boolean;
}) {
  const ids = new SvelteSet<string>();
  // Where the next range starts: the row pressed last. A selection made in the other view forgets it
  let anchor: string | null = null;

  function set(changed: readonly string[], selected: boolean): void {
    for (const id of changed)
      if (!selected) ids.delete(id);
      else if (options.isSelectable(id)) ids.add(id);
  }

  return {
    ids: ids as ReadonlySet<string>,
    // For the table
    onselectrow: ({
      rowId,
      selected,
      range,
    }: DataTableSelectRowEvent): void => {
      const id = String(rowId);
      const page = options.page();
      const from = range && anchor !== null ? page.indexOf(anchor) : -1;
      const to = page.indexOf(id);
      set(
        from === -1
          ? [id]
          : page.slice(Math.min(from, to), Math.max(from, to) + 1),
        selected,
      );
      anchor = id;
    },
    onselectpage: (selected: boolean): void => {
      set(options.page(), selected);
    },
    // For the second view
    select: (changed: readonly string[], selected: boolean): void => {
      anchor = null;
      set(changed, selected);
    },
  };
}
```

- A record that `selection.isSelectable` refuses is kept out of the set whichever view asks. The table shows what
  `isSelected` says, so such a row would stand there checked, and the user could not clear it.
- A selection made in the second view forgets where the last range started, so the next Shift press in the table does
  not select from a row the user has left.
- A change of the set makes the table ask `isSelected`, `isSelectable` and `name` again for the rows of the page. The
  cost follows the page's size, not the number of records.

## Rows in the browser

<!-- quick start: site/src/LinkedLocalPage.svelte -->

```svelte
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
  const matches = $derived(ask({ filters, search, limit: cap }));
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
```

**Into the table**, the restriction is a shorter list of `rows`. The user stays on their page, or on the last one when
the list ends before it. The pager's totals are then those of the shorter list. The table's own live text says nothing
of such a change, so the page has a status line of its own that announces the new count. "Reset table" does not clear
the restriction, which is your state: show it, and the way back, in the `criteria` snippet. With no row left the table
says "No data."; `messages.empty` says it in your words.

"Rows: Selected" is a choice of the user, not something that starts with the first selection: rows would vanish
under the pointer of a user who selects in the table. While it is on, clearing a row's box takes the row away.

**Out of the table**, the ids of all matching rows come from the query function, `createLocalQuery`, asked with the
source's filters and search over **all** the records. No sort is given, so none is computed. It reads its records once,
so the page makes it in a `$derived`, which follows a list that comes later or is replaced by another (not one you
`push` to).

**Bringing a record into view.** "Find" in a cell of the table moves the focus to the record in the second view. "Show
in the table" goes the other way: the page looks up the record's place in the table's present order and writes the
offset of its page. That sorts the rows once more for each press. A table whose rows come from a server cannot do this
unless the server tells the place; there, restrict the table to the selected rows instead.

Turning the page neither scrolls nor moves the focus, and `pointedRow` only draws. [Going to the row](#going-to-the-row)
shows a page that does the whole: it turns to the row's page, scrolls to it, marks it, and says so where a filter hides
it.

**A view that is hidden for a while.** Where the user chooses between both views and one, leave both in the page and
hide one with `display: none`; do not remove it with `{#if}`. The source or the connection holds the page, the sort,
the filters and the search, and your sets hold the selection, so those stay. The browser forgets the rest: note each
scroll place before the change and write it back after (a wider or taller box also resets it), and give the focus back
when the view that held it returns.

## Going to the row

The user presses a record in the second view, and the table shows its row, whichever page holds it. This is the page
`/row-into-view.html` of the test site, with the rows in the browser and the table in
[a pane](../styling.md#a-table-in-a-pane). `linked-records.ts` is the same as above.

<!-- quick start: site/src/RowIntoViewPage.svelte -->

```svelte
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
```

The two boxes that scroll and the mark of what is chosen are rules of the application's stylesheet:

```css
.row-into-view .views {
  display: flex;
  flex-wrap: wrap;
  gap: 2rem;
}
.row-into-view .views > * {
  flex: 1 1 18rem;
  min-inline-size: 0;
}
.row-into-view .marks {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  max-block-size: 20rem;
  overflow: auto;
}
.row-into-view .marks button {
  border: 1px solid;
  padding: 0.25rem 0.375rem;
}
.row-into-view button[aria-current="true"],
.row-into-view .sdt-row.chosen {
  outline: 3px solid;
  outline-offset: -3px;
}
@media screen and (min-width: 40rem) and (min-height: 36rem) {
  .row-into-view .sdt {
    max-block-size: 24rem;
  }
}
```

- **The page says where the row is**, in words and in a `role="status"`, as focus stays on what the user pressed: the
  row's number, "on another page" once the user has turned the page, "its search or filters hide it", or "not among the
  rows read so far" for a list that is still being read. Each comes with the button that helps, and nothing moves until
  it is pressed.
- **Wait before you scroll.** With `stickyHeader="region"` the table takes its pane back to the top in the frame after
  new rows are drawn, so a scroll right after the turn of the page is undone. First `await tick()`, then
  `requestAnimationFrame`. Of more than 250 new rows the later ones are drawn some frames after the first, so the page
  looks for the row again until it is there.
- **Only the box scrolls, never the page around it.** `scrollIntoView` also scrolls the page, which takes what the user
  pressed out of sight, and it knows nothing of a sticky header. So the page computes the way itself, and a row in sight
  stays where it is. In a window too small for the pane, as on a phone, nothing moves: the sentence says where the row
  is, and a link to the table can take the user there.
- **Looking up the place filters and sorts all rows once more** while a record is chosen, when the search, a filter, the
  sort or the rows change. Turning the page does not.
- **Rows from a server**: only the server can tell the row's place in the present order. Without that, restrict the
  table to the chosen records, as the second page below does.

## Rows from a server

<!-- quick start: site/src/LinkedServerPage.svelte -->

```svelte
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
        ? `Not changed: ${next.length} records were selected, and the table takes at most ${MAX_IDS}.`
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
          Reading all of them failed.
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
```

**Into the table**, the ids go with the table's request under a key of your own, here `nodes`. The rest stays
DataTables' request, to which its own clients add parameters the same way.

- The restriction changes in one handler, which then calls `table.onsearch` with the search as it is: one request, for
  the first page, and a running one is aborted. An `$effect` that calls `reload()` sends a second request when the page
  mounts, and keeps the page where a new restriction should start at the first.
- "Cancel" returns the table to the query of the rows on screen, and `cancel` returns the restriction with it.
- The ids go out in the type of the server's key column, and those that come back are turned into text before they are
  compared: `7` is not `"7"` in a `Set`.
- A server that does not know the key ignores it and answers all rows. `send` refuses an answer with more matching
  rows than ids were sent. That does not catch every case, as a search can leave few rows by itself: when the route is
  yours, let it refuse a list it cannot use, or repeat in its answer what it applied and compare that.
- With a first page loaded on the server ([the option `answer`](connect-a-server.md#the-first-page-from-the-server))
  the browser sends nothing at mount, so the server's load adds the key itself, and `initial` in the page is that same
  restriction, or "Cancel" would drop it.

**Out of the table**, a second request asks for the ids of all rows that match. `createConnectionRequest` builds it
from the filters and the search. It leaves out `nodes`, by the rule above, and the sort, which changes no match. It
also leaves out `searchSettings`: if your table has search options, add their values to the text and to the request,
as your `send` does. The request goes out again only when that text changes, not for a page or a sort, and a newer one
aborts it. The effect asks again when anything reactive changes that is read in it before the first `await`, in `post`
too: read a token kept in `$state` inside `untrack`. Each answer is kept with the text it was asked with: until the
next one arrives, or when it fails, the view stays as it was, and the notice and "Show all" speak only of the present
search. When the larger route fails, the page says so and asks the first one again, so "Show all" can be pressed once
more.

**The server holds the maximum.** Two routes answer the second request: one up to the soft cap, and one with a larger
maximum for "Show all". The page chooses the route and never sends a number. A route answers all the ids or, when they
are too many, none, with both counts.

**The routes** here are stand-ins ([site/src/linked-answers.ts](../../site/src/linked-answers.ts)). With
[datatables-backend](https://github.com/hniedner/datatables-backend), its guide [A table linked to a graph
view](https://github.com/hniedner/datatables-backend/blob/main/docs/usage.md#a-table-linked-to-a-graph-view) has them
in Python, with answers of the same form, with the checks they need. Two things to know there: send each id in the
type of the key column (a number for an integer key), and up to 256 ids go with the request, while a longer selection
is stored first and sent as one id. Whatever the server: the ids come from the browser, so the route checks them,
bounds their number and applies them on top of what the user may see, never in place of it.

## A table whose rows are relations

Beside a graph the table often lists relations: each row is an edge and stands for two records. The three channels and
their rules stay as they are. What is new is that a row's id is no record's id, so something has to turn one into the
other:

<!-- quick start: site/src/linked-relations.ts -->

```ts
// A table whose rows are relations beside a second view of the records they join (#1816): from relations to records and
// back. A record's id and a relation's id are never in one set
export interface Relation {
  readonly source: string;
  readonly kind: string;
  readonly target: string;
  // Which one it is, where several of one kind join the same two records in the same direction. Stored, not counted
  readonly number?: number;
}

// The row's id. JSON keeps the parts apart, whatever characters they hold
export const relationId = ({
  source,
  kind,
  target,
  number = 1,
}: Relation): string => JSON.stringify([source, kind, target, number]);

// The records at the ends of these relations
export const endsOf = (relations: Iterable<Relation>): Set<string> => {
  const ends = new Set<string>();
  for (const { source, target } of relations) ends.add(source).add(target);
  return ends;
};

// The relations that have one of these records at either end
export const touching = <Row extends Relation>(
  relations: readonly Row[],
  records: ReadonlySet<string>,
): Row[] =>
  relations.filter(
    ({ source, target }) => records.has(source) || records.has(target),
  );

// Where a second view marks one record at a time: the end that is not the record the table is about
export const otherEnd = (
  { source, target }: Relation,
  about: string,
): string => (source === about ? target : source);
```

**The row's id.** `getRowId` gives the id your source has for the relation, or `relationId`. A place in the list is no
id: it changes with the sort. Where a source can hold several relations of one kind between the same two records,
store a `number` with each when it is written, and never give it out again. A number counted at each request is no id
either: when the first of two relations is deleted, or a search leaves it out, the second takes its number, and with
it its selection.

**Selected.** Hold two sets, one of relations and one of records, and turn neither into the other when the user selects:

| The user selects | What is held       | What the other view marks                                                           |
| ---------------- | ------------------ | ----------------------------------------------------------------------------------- |
| rows             | the relations' ids | their edges, or where it marks records only, `endsOf` those relations               |
| records          | the records' ids   | the rows that touch one of them, by [`rowClass`](../styling.md), not by their boxes |

With one set for both, a selected record would tick the boxes of all its rows, and clearing one of them would have to
clear the record. If the user is to select all relations of a record, give that a button of its own that adds
their ids. With the rows in the browser they are those of `touching(...)` over all rows. With the rows from a server the
page holds only some of them, so ask a route for the ids, with a maximum as for the matches.

`endsOf` needs the selected relations themselves, and the selection holds ids only. With the rows in the browser, look
them up in all rows. With the rows from a server, keep each page's rows in a `Map` by their id as they arrive, and
read the selected ones from it: a row ticked on an earlier page is still there. Ids that came from a route or a link
were on no page, so have the route give source and target with them.

**Pointed.** `onpointrow` gives a relation's id. Mark its edge, or both of its ends. Where the second view marks one
record at a time and the table lists the relations of one record, `otherEnd` gives the one worth marking, since the
other is the same in every row. The other way round `pointedRow` takes one row, and a record can have many: use it for
an edge that is pointed at, and for a record leave it out, or mark its rows by `rowClass`.

**Restricted, into the table.** "Only the relations of these records" sends the records' ids, and the route keeps a
relation when either end is one of them. Say in the page which it is: with "both ends" the table lists what joins the
chosen records to each other, which is another question. The check in `send` that compares the number of rows with the
number of ids does not hold here, as one record has many relations: have the route repeat in its answer what it applied.

**Restricted, out of the table.** The second view needs the matching relations, and `endsOf` them, not the matching
rows' ids alone: records without their edges fall apart into single marks. Ask the matches' route for source, kind and
target, and count its maximum in relations. Where the second view can dim instead of hide, dim: what lies between two
matches then stays in sight.

## How many records

The table has no limit here, and neither has the local source. The numbers on these pages are the application's:

- **A soft cap** (100 here), up to which the second view follows the table without being asked. Above it the view is not
  narrowed at all. The page says how many records match and offers "Show all", for that search alone. It never shows the
  first hundred: a cut list depends on the order and reads as the whole result. While nothing is filtered every record
  matches, none is left out, and the page says nothing.
- **A larger maximum for "Show all"** on a server (150 here, so that the page can show it; yours may be thousands).
  Above it the page only names the count.
- **The ids one request may carry** (256 here). Above it the page says so and leaves the table as it is.

Set the soft cap to what your second view draws well. For rows in the browser it can be a setting of the user, kept in a
variable of your own, as the comment in the code says.

## The restriction in the page's address

Keep it beside the query ([Reading and writing the query](connect-a-server.md#reading-and-writing-the-query)): a
short list as text, a long one stored on your server under an id. Read it before the source or the connection is
created, so the first rows are already restricted, and check each id as any text from a link. A restriction is what the
page shows, not what the user may see: that is your server's own check
([When users may see different rows](own-server.md#when-users-may-see-different-rows)). A saved offset can lie
past the end of the restricted rows. The local source then starts at the first page; the connection helper asks for the
offset as given and, when that answer has no rows, for the last page. Write offset 0 when the restriction in the address
is not the one the offset was saved with.

`src/lib/restriction.ts` of the consumer project reads a short list. What it cannot read is an empty list, which must show no row, never all rows. So limit the rows themselves by it, as `rows.filter(({ id }) => ids === null || ids.includes(id))` does, here or on your server; as a filter of the query an empty list would filter nothing:

<!-- quick start: consumer/src/lib/restriction.ts -->

```ts
// The ids a page's address limits the table to, for example `?only=o03,o07`. Anyone can put any text in a link, so an
// id not written as yours are is left out, and more ids than your page writes are refused as a whole.

// The most ids the page writes into an address
const MAX = 100;

// `null` when the address has no limit: all rows. A limit that cannot be read is an empty list, which shows no row,
// never all of them
export function onlyIds(params: Pick<URLSearchParams, "get">): string[] | null {
  const text = params.get("only");
  if (text === null) return null;
  const ids = text.split(",", MAX + 1);
  return ids.length > MAX
    ? []
    : [...new Set(ids.filter((id) => /^o\d{1,9}$/.test(id)))];
}
```
