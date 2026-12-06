<script lang="ts">
  import {
    DataTable,
    type DataTableColumn,
    type DataTableColumnState,
    type DataTableFilterState,
    type DataTableMessages,
    type DataTableSortEntry,
  } from "@coding_doc/sveltedt";

  // The page of the real-browser column chooser tests (spec/table.md section 12): the section's example columns Name,
  // Code and Date, all three sortable, Name with a text filter, over two synthetic rows, so the region is no Tab stop,
  // and a class (site/src/app.css) that keeps the table clear of the open chooser.
  // `oncolumnstate` records a copy of each next state in window.__calls and applies it, as an application does, unless
  // `?still` is given (COL-06, COL-11, COL-12). `?words` gives the column words in German (COL-23, COL-30).
  // `?many` adds 997 synthetic columns after Date, 1000 in all (COL-30's count). `?reset` passes an `onreset`, counted
  // in `resets` (COL-20). A test replaces `columnState`, `filters`, `sort` and `status` through window.__table.set and
  // reads every `oncolumnstate`, `onsort` and `onfilter` argument from window.__calls, with `escapes`, the Escape keys
  // an application listener on `document` received, added before the table mounts (COL-28). `?form` puts the table in
  // a form with a text field "Note" and a submit button "Save", whose submits are counted in `submits` and go nowhere
  // (FILT-65). `?nostate` passes no `oncolumnstate` (COL-13). `?widths` is the page of the column widths (COL-21,
  // COL-22, COL-33, COL-35, COL-36): the region is 600 px wide, the first column's left padding of COL-27 is dropped
  // (it would add 320 px to Name's width), and row 1's Name is "Supercalifragilisticexpialidocious". A test sets
  // `cellBorders` through window.__table.set. `?words` also words the separator ("Breite Name", COL-36).
  interface Item {
    id: string;
    name: string;
    code: string;
    date: string;
  }
  const query = new URLSearchParams(location.search);

  // Raw: the table and structuredClone get plain objects, not state proxies
  let columnState = $state.raw<DataTableColumnState | null>({ hidden: [] });
  let filters = $state.raw<Record<string, DataTableFilterState>>({});
  let sort = $state.raw<DataTableSortEntry[]>([]);
  let status = $state.raw<"loading" | "ready">("ready");
  let cellBorders = $state.raw(false);
  const calls: {
    oncolumnstate: unknown[];
    onsort: unknown[];
    onfilter: unknown[];
    escapes: number;
    submits: number;
    resets: number;
  } = {
    oncolumnstate: [],
    onsort: [],
    onfilter: [],
    escapes: 0,
    submits: 0,
    resets: 0,
  };
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") calls.escapes += 1;
  });
  Object.assign(window, {
    __calls: calls,
    __table: {
      set: (next: {
        columnState?: DataTableColumnState | null;
        filters?: Record<string, DataTableFilterState>;
        sort?: DataTableSortEntry[];
        status?: "loading" | "ready";
        cellBorders?: boolean;
      }): void => {
        for (const key of Object.keys(next))
          if (
            ![
              "columnState",
              "filters",
              "sort",
              "status",
              "cellBorders",
            ].includes(key)
          )
            throw new Error(`unknown prop ${key}`);
        if ("columnState" in next) columnState = next.columnState ?? null;
        if (next.filters) filters = next.filters;
        if (next.sort) sort = next.sort;
        if (next.status) status = next.status;
        if (next.cellBorders !== undefined) cellBorders = next.cellBorders;
      },
    },
  });

  const rows: Item[] = [
    {
      id: "r1",
      name: query.has("widths")
        ? "Supercalifragilisticexpialidocious"
        : "Item 1",
      code: "C-1",
      date: "2026-01-01",
    },
    { id: "r2", name: "Item 2", code: "C-2", date: "2026-01-02" },
  ];
  const columns: DataTableColumn<Item>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
      filter: { kind: "text" },
    },
    {
      id: "code",
      label: "Code",
      value: ({ row }) => row.code,
      sortable: ["asc", "desc"],
    },
    {
      id: "date",
      label: "Date",
      value: ({ row }) => row.date,
      sortable: ["asc", "desc"],
    },
    ...Array.from(
      { length: query.has("many") ? 997 : 0 },
      (_, index): DataTableColumn<Item> => ({
        id: `extra-${index + 1}`,
        label: `Extra ${index + 1}`,
        value: () => `x${index + 1}`,
      }),
    ),
  ];
  // The column words in another language (COL-23)
  const german: Partial<DataTableMessages> = {
    columns: "Spalten",
    hiddenColumn: (label) => `${label} (ausgeblendet)`,
    sortSummary: ({ entries }) =>
      `Sortiert: ${entries
        .map(
          ({ displayLabel, direction }) =>
            `${displayLabel} ${direction === "asc" ? "aufsteigend" : "absteigend"}`,
        )
        .join(", dann ")}`,
    moveEarlier: "Nach vorn",
    moveLater: "Nach hinten",
    columnMoved: ({ label, position, count }) =>
      `${label} steht jetzt an Position ${position} von ${count}`,
  };
  // The separator's name in German (COL-36). `columnWidth` is a message key of the feature: until the type has it, it
  // is spread in from an untyped object
  const widthWords: object = {
    columnWidth: (label: string) => `Breite ${label}`,
  };
  const getRowId = ({ row }: { row: Item }): string => row.id;
  const nothing = (): void => undefined;
</script>

{#snippet items()}
  <DataTable
    {rows}
    {columns}
    {getRowId}
    caption="Items"
    regionLabel="Items table"
    {sort}
    {filters}
    {columnState}
    {status}
    {cellBorders}
    onreset={query.has("reset")
      ? () => {
          calls.resets += 1;
        }
      : undefined}
    messages={query.has("words") ? { ...german, ...widthWords } : undefined}
    onsort={(next) => {
      calls.onsort.push(structuredClone(next));
    }}
    onfilter={(change) => {
      calls.onfilter.push(structuredClone(change));
    }}
    onclearfilter={nothing}
    onclearfilters={nothing}
    oncolumnstate={query.has("nostate")
      ? undefined
      : (next: DataTableColumnState) => {
          calls.oncolumnstate.push(structuredClone(next));
          if (!query.has("still")) columnState = next;
        }}
  />
{/snippet}

<main class={query.has("widths") ? "columns-page widths" : "columns-page"}>
  <h1>Column chooser</h1>
  {#if query.has("form")}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        calls.submits += 1;
      }}
    >
      <label>Note <input name="note" /></label>
      {@render items()}
      <button>Save</button>
    </form>
  {:else}
    {@render items()}
  {/if}
</main>
