<script lang="ts">
  import {
    DataTable,
    type DataTableColumn,
    type DataTableColumnState,
    type DataTableDensity,
    type DataTableFilterState,
    type DataTableMessages,
    type DataTableSortEntry,
  } from "@coding_doc/sveltedt";

  // The page of the real-browser column chooser tests: the section's example columns Name,
  // Code and Date, all three sortable, Name with a text filter, over two synthetic rows, so the region is no Tab stop,
  // and a class (site/src/app.css) that keeps the table clear of the open chooser.
  // `oncolumnstate` records a copy of each next state in window.__calls and applies it, as an application does, unless
  // `?still` is given (COL-06, COL-11, COL-12). `?words` gives the column words in German (COL-23, COL-30).
  // `?many` adds 997 synthetic columns after Date, 1000 in all (COL-30's count); `?many=<n>` adds n, "Extra 1" to
  // "Extra n" (ids `extra-1` ...: COL-44 to COL-46 use 7 and 8). `?reset` passes an `onreset`, counted
  // in `resets` (COL-20). A test replaces `columnState`, `filters`, `sort` and `status` through window.__table.set and
  // reads every `oncolumnstate`, `onsort` and `onfilters` argument from window.__calls, with `escapes`, the Escape keys
  // an application listener on `document` received, added before the table mounts (COL-28). `?form` puts the table in
  // a form with a text field "Note" and a submit button "Save", whose submits are counted in `submits` and go nowhere
  // (FILT-65). `?nostate` passes no `oncolumnstate` (COL-13). `?widths` is the page of the column widths (COL-21,
  // COL-22, COL-33, COL-35, COL-36): the region is 600 px wide, the first column's left padding of COL-27 is dropped
  // (it would add 320 px to Name's width), and row 1's Name is "Supercalifragilisticexpialidocious". A test sets
  // `cellBorders` and `density` through window.__table.set. `?words` also words the separator ("Breite Name") and the chooser's width
  // buttons ("Schmaler", "Breiter", COL-36). `?footer` is the page of the column footers (FTR-04, FTR-05, FTR-09), off by
  // default so the other specs keep their cells and rows: Name's footer is "2 items", Code has `align: 'end'` and the
  // footer "C", Date's footer is a snippet (the text "Latest" in an `em`); it combines with `?widths`. `?align=<value>`
  // gives Code that `align` (THEME-30). `?longlabel` gives Code the label "Code of the item as the supplier writes it
  // on the delivery note, SupplierItemCodeOnTheDeliveryNote", with a word longer than its room (COL-42).
  // `?stickyHeader` gives `stickyHeader` and `stickyTop` 48 (the drop line over a stuck header, COL-39).
  interface Item {
    id: string;
    name: string;
    code: string;
    date: string;
  }
  const query = new URLSearchParams(location.search);
  const footers = query.has("footer");
  // How many synthetic columns follow Date: none, 997 for a bare `?many`, or the count given
  const many = query.has("many") ? Number(query.get("many") || 997) : 0;
  const align = query.get("align") as DataTableColumn<Item>["align"] | null;

  // Raw: the table and structuredClone get plain objects, not state proxies
  let columnState = $state.raw<DataTableColumnState | null>({ hidden: [] });
  // `?inplace`: an application's own deep state, of which it changes one width and never the object
  const inPlace: { hidden: string[]; widths: Record<string, number> } = $state({
    hidden: [],
    widths: { name: 200, code: 120, date: 120 },
  });
  let filters = $state.raw<Record<string, DataTableFilterState>>({});
  let sort = $state.raw<DataTableSortEntry[]>([]);
  let status = $state.raw<"loading" | "ready">("ready");
  let cellBorders = $state.raw(false);
  let density = $state.raw<DataTableDensity>("normal");
  const calls: {
    oncolumnstate: unknown[];
    onsort: unknown[];
    onfilters: unknown[];
    escapes: number;
    submits: number;
    resets: number;
  } = {
    oncolumnstate: [],
    onsort: [],
    onfilters: [],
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
        density?: DataTableDensity;
      }): void => {
        for (const key of Object.keys(next))
          if (
            ![
              "columnState",
              "filters",
              "sort",
              "status",
              "cellBorders",
              "density",
            ].includes(key)
          )
            throw new Error(`unknown prop ${key}`);
        if ("columnState" in next) columnState = next.columnState ?? null;
        if (next.filters) filters = next.filters;
        if (next.sort) sort = next.sort;
        if (next.status) status = next.status;
        if (next.cellBorders !== undefined) cellBorders = next.cellBorders;
        if (next.density) density = next.density;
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
      ...(footers ? { footer: "2 items" } : {}),
    },
    {
      id: "code",
      label: query.has("longlabel")
        ? "Code of the item as the supplier writes it on the delivery note, SupplierItemCodeOnTheDeliveryNote"
        : "Code",
      value: ({ row }) => row.code,
      sortable: ["asc", "desc"],
      ...(footers ? { align: "end", footer: "C" } : {}),
      ...(align ? { align } : {}),
    },
    {
      id: "date",
      label: "Date",
      value: ({ row }) => row.date,
      sortable: ["asc", "desc"],
      ...(footers ? { footer: dateFooter } : {}),
    },
    ...Array.from({ length: many }, (_, index): DataTableColumn<Item> => ({
      id: `extra-${index + 1}`,
      label: `Extra ${index + 1}`,
      value: () => `x${index + 1}`,
    })),
  ];
  // The column words in another language (COL-23)
  const german: Partial<DataTableMessages> = {
    columns: "Spalten",
    findColumns: "Spalten finden",
    noColumns: "Keine Spalte passt.",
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
    moveToStart: "Ganz nach vorn",
    moveToEnd: "Ganz nach hinten",
    columnMore: "Weitere Aktionen",
    columnMoved: ({ label, position, count }) =>
      `${label} steht jetzt an Position ${position} von ${count}`,
    columnResized: ({ label, width }) =>
      `${label} ist jetzt ${width} Pixel breit`,
    columnWidth: (label) => `Breite ${label}`,
    narrower: "Schmaler",
    wider: "Breiter",
  };
  const getRowId = ({ row }: { row: Item }): string => row.id;
</script>

{#snippet dateFooter()}
  <em>Latest</em>
{/snippet}

{#snippet items()}
  <DataTable
    {rows}
    {columns}
    {getRowId}
    caption="Items"
    regionLabel="Items table"
    {sort}
    {filters}
    columnState={query.has("inplace") ? inPlace : columnState}
    {status}
    {cellBorders}
    {density}
    stickyHeader={query.has("stickyHeader")}
    stickyTop={query.has("stickyHeader") ? 48 : undefined}
    onreset={query.has("reset")
      ? () => {
          calls.resets += 1;
        }
      : undefined}
    messages={query.has("words") ? german : undefined}
    onsort={(next) => {
      calls.onsort.push(structuredClone(next));
    }}
    onfilters={(next) => {
      calls.onfilters.push(structuredClone(next));
    }}
    oncolumnstate={query.has("nostate")
      ? undefined
      : (next: DataTableColumnState) => {
          calls.oncolumnstate.push($state.snapshot(next));
          if (query.has("inplace")) Object.assign(inPlace.widths, next.widths);
          else if (!query.has("still")) columnState = next;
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
