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
  // Code and Date, all three sortable, Name with a text filter, over two synthetic rows, so the region is no Tab stop.
  // `oncolumnstate` records a copy of each next state in window.__calls and applies it, as an application does, unless
  // `?still` is given (COL-06). `?words` gives the column words in German (COL-23). A test replaces `columnState`,
  // `filters` and `sort` through window.__table.set and reads every `oncolumnstate`, `onsort` and `onfilter` argument
  // from window.__calls, with `escapes`, the Escape keys an application listener on `document` received, added before
  // the table mounts (COL-28). `?form` puts the table in a form with a text field "Note" and a submit button "Save",
  // whose submits are counted in `submits` and go nowhere (FILT-65).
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
  const calls: {
    oncolumnstate: unknown[];
    onsort: unknown[];
    onfilter: unknown[];
    escapes: number;
    submits: number;
  } = { oncolumnstate: [], onsort: [], onfilter: [], escapes: 0, submits: 0 };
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
      }): void => {
        for (const key of Object.keys(next))
          if (!["columnState", "filters", "sort"].includes(key))
            throw new Error(`unknown prop ${key}`);
        if ("columnState" in next) columnState = next.columnState ?? null;
        if (next.filters) filters = next.filters;
        if (next.sort) sort = next.sort;
      },
    },
  });

  const rows: Item[] = [
    { id: "r1", name: "Item 1", code: "C-1", date: "2026-01-01" },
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
    messages={query.has("words") ? german : undefined}
    onsort={(next) => {
      calls.onsort.push(structuredClone(next));
    }}
    onfilter={(change) => {
      calls.onfilter.push(structuredClone(change));
    }}
    onclearfilter={nothing}
    onclearfilters={nothing}
    oncolumnstate={(next: DataTableColumnState) => {
      calls.oncolumnstate.push(structuredClone(next));
      if (!query.has("still")) columnState = next;
    }}
  />
{/snippet}

<main>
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
