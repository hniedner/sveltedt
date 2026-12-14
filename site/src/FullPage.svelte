<script lang="ts">
  import {
    DataTable,
    Pagination,
    type DataTableColumn,
    type DataTableColumnState,
    type DataTableDensity,
    type DataTableSelectRowEvent,
  } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import { untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { CODES, fullList, type FullRow } from "./full-list.ts";

  // The full page (spec/site.md section 6): one table holding the second fixed list with every feature on, which
  // spec/table.md sections 16 and 18 run on. The page sorts, filters, searches and pages its own list through the
  // local data source: the site's server answers files only (FULL-02). Its props come from the URL (full.ts):
  // `unknown` is the text shown instead of the table for a `tokens`, `dir`, `rows` or `status` value the page does not
  // know (FULL-03, FULL-08, FULL-04, FULL-07); the variants and the density as VIEW-02 and VIEW-05 read them; `empty`
  // gives the table no rows; `pageSize` and `page` reach the source and the pager unchecked, so a value they refuse
  // shows by their own fault handling (FULL-04); `stickyHeader` gives the table its sticky header (FULL-16)
  const {
    unknown,
    striped,
    hover,
    cellBorders,
    orderColumn,
    density,
    empty = false,
    pageSize = 30,
    page = 1,
    status,
    stickyHeader = false,
  }: {
    unknown?: string;
    striped?: unknown;
    hover?: unknown;
    cellBorders?: unknown;
    orderColumn?: unknown;
    density?: string;
    empty?: boolean;
    pageSize?: number;
    page?: number;
    status?: "loading" | "stopped";
    stickyHeader?: boolean;
  } = $props();
  // The loading and stopped states by URL (FULL-07): the state with its button, "Cancel" or "Try again", whose callback
  // changes nothing, so the state stays for every check that reads it
  const nothing = (): void => {};
  const phase = $derived(
    status === "loading"
      ? { status, oncancel: nothing }
      : status === "stopped"
        ? { status, onretry: nothing }
        : {},
  );

  const columns: DataTableColumn<FullRow>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
      filter: { kind: "text" },
      // The sticky leading column (FULL-05)
      sticky: true,
    },
    {
      id: "code",
      label: "Code",
      cell: code,
      sortable: ["asc", "desc"],
      filter: {
        kind: "categorical",
        options: CODES.map((value) => ({ value, label: value })),
      },
    },
    {
      id: "date",
      label: "Date",
      cell: date,
      sortable: ["asc", "desc"],
      // The footer row (FULL-12): every date of the list is in April 2026, so it holds on every page, sort and filter
      footer: "April 2026",
    },
  ];
  // The page's own criterion (FULL-13): a range of dates, applied to the list before the table's sort, filters,
  // search and pages; the table knows only its own, so its information line counts no filtered total for it
  const RANGES: Record<
    "all" | "first" | "second",
    { label: string; from?: string; to?: string }
  > = {
    all: { label: "All of April" },
    first: { label: "1 to 15 April", from: "2026-04-01", to: "2026-04-15" },
    second: { label: "16 to 30 April", from: "2026-04-16", to: "2026-04-30" },
  };
  let dates = $state<keyof typeof RANGES>("all");
  const inRange = ({ date }: FullRow): boolean => {
    const { from, to } = RANGES[dates];
    return (
      from === undefined || to === undefined || (from <= date && date <= to)
    );
  };
  // A new criterion starts at the first page, as the table's own sort, filters and search do
  function choose(next: keyof typeof RANGES): void {
    source.query = { ...source.query, offset: 0 };
    dates = next;
  }
  // The initial query is read once, at creation: the page's props come from the URL and do not change after the mount
  const source = createLocalSource<FullRow>({
    rows: () => (empty ? [] : fullList.filter(inRange)),
    columns: { name: {}, code: {}, date: { type: "date" } },
    locale: "en",
    query: untrack(() => ({ limit: pageSize, offset: (page - 1) * pageSize })),
  });
  const getRowId = ({ row }: { row: FullRow }): string => row.id;

  // The application's state the table reports changes of: the column state (the chooser and the widths: given, so
  // the columns are resizable, each 150 px wide until resized), the selected rows and the open details
  let columnState = $state.raw<DataTableColumnState>({
    hidden: [],
    widths: {},
  });
  const selected = new SvelteSet<string | number>();
  let expanded = $state.raw<(string | number)[]>([]);
  const selection = {
    isSelected: ({ row }: { row: FullRow }) => selected.has(row.id),
    name: ({ row }: { row: FullRow }) => `Select ${row.id}`,
  };
  // The anchor of a Shift range (FULL-10): the row whose box was pressed last, with or without Shift. A Shift press
  // gives every row shown from the anchor to the pressed row the pressed box's next state; with no anchor, or one not
  // shown, it changes the pressed row only
  let anchor: string | number | undefined;
  function onselectrow({
    rowId,
    selected: on,
    range,
  }: DataTableSelectRowEvent): void {
    const ids: (string | number)[] = source.table.rows.map((row) => row.id);
    const from = range && anchor !== undefined ? ids.indexOf(anchor) : -1;
    const to = ids.indexOf(rowId);
    const span =
      from === -1
        ? [rowId]
        : ids.slice(Math.min(from, to), Math.max(from, to) + 1);
    for (const id of span)
      if (on) selected.add(id);
      else selected.delete(id);
    anchor = rowId;
  }
  // The header box selects or clears the rows on the page
  function onselectpage(on: boolean): void {
    for (const row of source.table.rows)
      if (on) selected.add(row.id);
      else selected.delete(row.id);
  }
  // The class rules (FULL-11): the Oak rows in italics, the Date cells of 1 to 7 April underlined; neither changes a
  // colour or a line height
  const rowClass = ({ row }: { row: FullRow }): string | undefined =>
    row.name === "Oak" ? "italic" : undefined;
  const cellClass = ({
    row,
    column,
  }: {
    row: FullRow;
    column: DataTableColumn<FullRow>;
  }): string | undefined =>
    column.id === "date" && row.date <= "2026-04-07" ? "underline" : undefined;
  // The rows whose Date cell holds the cell actions (FULL-15)
  const ACTION_ROWS = new Set(["r1", "r2", "r3"]);
  // The cell menu's items (FULL-15) change the page's own state, as the details button and the row's box would; the
  // table calls no callback for them, and a Shift range keeps its anchor
  function toggleDetails(id: string): void {
    expanded = expanded.includes(id)
      ? expanded.filter((open) => open !== id)
      : [...expanded, id];
  }
  function toggleSelected(id: string): void {
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
  }
  const detailName = ({ row }: { row: FullRow }): string =>
    `Details for ${row.id}`;

  // Test-site plumbing, not an application pattern: each callback the page passes is logged by name in
  // window.__calls, so a test can tell that a key called none (A11Y-43); the no-op "Cancel" and "Try again" of the
  // loading and stopped states above are not, as no such test runs in them
  const calls: string[] = [];
  Object.assign(window, { __calls: calls });
  const logged =
    <A extends unknown[]>(name: string, call: (...args: A) => void) =>
    (...args: A): void => {
      calls.push(name);
      call(...args);
    };
</script>

<!-- The code, then the row's further lines, one per line (r2's five lines) -->
{#snippet code({ row }: { readonly row: FullRow })}
  {#each [row.code, ...row.lines] as line, index (index)}<span
      class="line block"
    >
      {line}
    </span>{/each}
{/snippet}

<!-- The page's criterion (FULL-13) and its action (FULL-14): "Clear selection" clears the set, on every page -->
{#snippet criteria()}
  <label class="inline-flex items-center gap-1">
    Dates
    <select
      value={dates}
      onchange={(event) =>
        choose(event.currentTarget.value as keyof typeof RANGES)}
      class="h-7 border px-1"
    >
      {#each Object.entries(RANGES) as [value, { label }] (value)}
        <option {value}>{label}</option>
      {/each}
    </select>
  </label>
{/snippet}

{#snippet actions()}
  <button
    type="button"
    class="min-h-6 border px-2"
    onclick={() => selected.clear()}
  >
    Clear selection
  </button>
{/snippet}

<!-- The cell actions (FULL-15): the date, then on a line of its own a link and the page's own menu, a popover its button
     opens without a script; each item acts on the row and closes the menu, which returns focus to its button. The
     row's id is in the two names, not in visually hidden text: positioned out of the cell, that would spill it. Rows
     r1 to r3 only: on all 30, the page's walks of every control outgrow their time limits -->
{#snippet date({ row }: { readonly row: FullRow })}
  <span class="block">{row.date}</span>
  {#if ACTION_ROWS.has(row.id)}<span class="flex flex-wrap items-center gap-2">
      <a
        href="#{row.id}"
        aria-label="Open {row.id}"
        class="inline-flex min-h-6 items-center"
      >
        Open
      </a>
      <button
        type="button"
        popovertarget="menu-{row.id}"
        aria-label="Actions for {row.id}"
        class="min-h-6 border px-2"
      >
        Actions
      </button>
      <span id="menu-{row.id}" popover class="cell-menu">
        <button
          type="button"
          popovertarget="menu-{row.id}"
          popovertargetaction="hide"
          class="block min-h-6 w-full px-2 text-start"
          onclick={() => toggleDetails(row.id)}
        >
          {expanded.includes(row.id) ? "Hide" : "Show"} details of {row.id}
        </button>
        <button
          type="button"
          popovertarget="menu-{row.id}"
          popovertargetaction="hide"
          class="block min-h-6 w-full px-2 text-start"
          onclick={() => toggleSelected(row.id)}
        >
          {selected.has(row.id) ? "Remove" : "Add"}
          {row.id}
          {selected.has(row.id) ? "from" : "to"} selection
        </button>
      </span>
    </span>{/if}
{/snippet}

{#snippet detail({ row }: { readonly row: FullRow })}
  <p>{row.name}, {row.code}, {row.date}</p>
{/snippet}

<main>
  {#if unknown !== undefined}
    <p>{unknown}</p>
  {:else}
    <h1>Full page</h1>
    <DataTable
      {...source.table}
      {...phase}
      onsort={logged("onsort", source.table.onsort)}
      onfilters={logged("onfilters", source.table.onfilters)}
      onsearch={logged("onsearch", source.table.onsearch)}
      onreset={logged("onreset", () => {
        dates = "all";
        source.table.onreset();
      })}
      {criteria}
      {actions}
      {columns}
      {getRowId}
      caption="Trees"
      regionLabel="Trees table"
      {stickyHeader}
      {columnState}
      oncolumnstate={logged(
        "oncolumnstate",
        (next: DataTableColumnState) => (columnState = next),
      )}
      {selection}
      {rowClass}
      {cellClass}
      onselectrow={logged("onselectrow", onselectrow)}
      onselectpage={logged("onselectpage", onselectpage)}
      {detail}
      {detailName}
      {expanded}
      onexpand={logged(
        "onexpand",
        (next: (string | number)[]) => (expanded = next),
      )}
      striped={striped as boolean | undefined}
      hover={hover as boolean | undefined}
      cellBorders={cellBorders as boolean | undefined}
      orderColumn={orderColumn as boolean | undefined}
      density={density as DataTableDensity | undefined}
    />
    {#if source.pager}
      <Pagination
        {...source.pager}
        onpage={logged("onpage", source.pager.onpage)}
        onsize={logged("onsize", source.pager.onsize)}
        label="Trees pages"
        sizes={[3, 30]}
      />
    {/if}
  {/if}
</main>
