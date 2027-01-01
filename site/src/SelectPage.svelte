<script lang="ts">
  import {
    DataTable,
    type DataTableColumn,
    type DataTableColumnState,
    PageSize,
    type DataTableSelectRowEvent,
  } from "@coding_doc/sveltedt";

  // The page of the real-browser selection and child-row tests, and the view of
  // both on "New in this release": the rows r1 "Beta" and r2 "alpha" and the columns Name, Code and Date of the
  // column statements, with `selection`, a `detail` snippet (the paragraph "More about <name>" and the link "Open
  // <name>"), a Name cell holding the link "Go <name>" (CHILD-16) and `oncolumnstate`, so each column has a grip
  // (COL-13). Every callback records a copy of its argument in window.__calls and applies it, as an application does,
  // unless `?still` is given, where the selection callbacks change nothing (SEL-05). `?nodetail` drops the details
  // column (SEL-09). `?form` puts the table in a form with a text field "Note" and a submit button "Save", whose
  // submits are counted in window.__calls.submits and go nowhere (SEL-18); a `PageSize` stands beside the field
  // (PAGE-44). `?chosen` draws only the selected rows, a list of chosen rows: a box unticked takes its row away.
  // `?refuse=r1` (ids joined by commas) gives `isSelectable`, which refuses those rows, and "select page" leaves them
  // out, as an application does (PRD-B34); without it there is no `isSelectable`. `?stickyHeader` and
  // `?stickyHeader=region` give that prop, `?stickyCols` makes Name sticky. `?nested` puts a table "Parts" with boxes in
  // each detail row. A test replaces `rows`, `selected`,
  // `expanded` and `columnState` through window.__table.set.
  interface Item {
    id: string;
    name: string;
    code: string;
    date: string;
  }
  const query = new URLSearchParams(location.search);
  const both: Item[] = [
    { id: "r1", name: "Beta", code: "C-1", date: "2026-01-01" },
    { id: "r2", name: "alpha", code: "C-2", date: "2026-01-02" },
  ];

  // Raw: the table and structuredClone get plain objects, not state proxies
  let rows = $state.raw<Item[]>(both);
  let selected = $state.raw<string[]>([]);
  let expanded = $state.raw<(string | number)[]>([]);
  let columnState = $state.raw<DataTableColumnState>({ hidden: [] });
  const calls: {
    onselectrow: DataTableSelectRowEvent[];
    onselectpage: boolean[];
    onexpand: (string | number)[][];
    oncolumnstate: DataTableColumnState[];
    onsize: number[];
    submits: number;
  } = {
    onselectrow: [],
    onselectpage: [],
    onexpand: [],
    oncolumnstate: [],
    onsize: [],
    submits: 0,
  };
  Object.assign(window, {
    __calls: calls,
    __table: {
      set: (next: {
        rows?: Item[];
        selected?: string[];
        expanded?: (string | number)[];
        columnState?: DataTableColumnState;
      }): void => {
        for (const key of Object.keys(next))
          if (!["rows", "selected", "expanded", "columnState"].includes(key))
            throw new Error(`unknown prop ${key}`);
        if (next.rows) rows = next.rows;
        if (next.selected) selected = next.selected;
        if (next.expanded) expanded = next.expanded;
        if (next.columnState) columnState = next.columnState;
      },
    },
  });

  const columns: DataTableColumn<Item>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      cell: go,
      sticky: query.has("stickyCols"),
    },
    {
      id: "code",
      label: "Code",
      value: ({ row }) => row.code,
    },
    {
      id: "date",
      label: "Date",
      value: ({ row }) => row.date,
    },
  ];
  const getRowId = ({ row }: { row: Item }): string => row.id;
  const still = query.has("still");
  const sticky = query.get("stickyHeader");
  const stickyHeader = sticky === "region" ? sticky : sticky !== null;
  const refused = query.get("refuse")?.split(",");
  const drawn = $derived(
    query.has("chosen")
      ? rows.filter((row) => selected.includes(row.id))
      : rows,
  );
</script>

{#snippet go({ row }: { readonly row: Item })}
  <a href="#go-{row.id}">Go {row.name}</a>
{/snippet}

{#snippet detail({ row }: { readonly row: Item })}
  <p>More about {row.name}</p>
  <a href="#open-{row.id}">Open {row.name}</a>
  {#if query.has("nested")}<DataTable
      rows={[row]}
      columns={[columns[1]]}
      {getRowId}
      caption="Parts"
      regionLabel="Parts table"
      selection={{
        isSelected: () => false,
        name: () => `Select part ${row.code}`,
      }}
      onselectrow={() => undefined}
      onselectpage={() => undefined}
    />{/if}
{/snippet}

{#snippet items()}
  <DataTable
    rows={drawn}
    {columns}
    {getRowId}
    {stickyHeader}
    caption="Items"
    regionLabel="Items table"
    {columnState}
    oncolumnstate={(next: DataTableColumnState) => {
      calls.oncolumnstate.push(structuredClone(next));
      columnState = next;
    }}
    selection={{
      isSelected: ({ row }: { row: Item }) => selected.includes(row.id),
      name: ({ row }: { row: Item }) => `Select row ${row.name}`,
      ...(refused && {
        isSelectable: ({ row }: { row: Item }) => !refused.includes(row.id),
      }),
    }}
    onselectrow={(event: DataTableSelectRowEvent) => {
      calls.onselectrow.push(structuredClone(event));
      if (still) return;
      const { rowId, selected: on } = event;
      selected = on
        ? [...selected, String(rowId)]
        : selected.filter((id) => id !== rowId);
    }}
    onselectpage={(on: boolean) => {
      calls.onselectpage.push(on);
      if (!still)
        selected = on
          ? rows.map((row) => row.id).filter((id) => !refused?.includes(id))
          : [];
    }}
    detail={query.has("nodetail") ? undefined : detail}
    detailName={({ row }: { row: Item }) => `Details for ${row.name}`}
    {expanded}
    onexpand={(next: (string | number)[]) => {
      calls.onexpand.push(structuredClone(next));
      expanded = next;
    }}
  />
{/snippet}

<main>
  <h1>Selection and child rows</h1>
  {#if query.has("form")}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        calls.submits += 1;
      }}
    >
      <label>Note <input name="note" /></label>
      <PageSize
        limit={10}
        sizes={[10, 25]}
        onsize={(size: number) => calls.onsize.push(size)}
      />
      {@render items()}
      <button>Save</button>
    </form>
  {:else}
    {@render items()}
  {/if}
</main>
