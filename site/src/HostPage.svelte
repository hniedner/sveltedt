<script lang="ts">
  import {
    DataTable,
    PageSize,
    Pagination,
    type DataTableColumn,
    type DataTableColumnState,
    type DataTableProps,
  } from "@coding_doc/sveltedt";

  // The page of the host-independence statements (THEME-10, THEME-11): the table of THEME-10 over synthetic rows, as
  // many as ?rows= says (default 2); with ?app it sits inside an element with class app and a second table follows
  // outside it (THEME-11). The controls' statements (THEME-51, SORT-25, PAGE-36) add: ?controls, both columns sortable
  // and filtered, with "Reset table" and the search field; ?failed, "Try again"; ?loading, loading with `oncancel`;
  // ?pager, a Pagination beside the table. THEME-26 adds ?align=<value>: the columns Name and Code, Code's align the
  // value ("absent" leaves it out; "null" and "undefined" give those values), and a text filter on Code. THEME-68 adds
  // ?rowheader: the rows r1 { Beta, B-2 } and r2 { alpha, A-1 }, the columns Name, with rowHeader true, and Code; with
  // ?align=<value> as well, the value is the align of both columns, and neither column has a filter. The layout
  // statements add: ?snippets, a heading snippet with an h2 and an actions snippet with a button "Export", a link
  // "Help", a span "Hint", a label "Size" around a select and an input "Note" (THEME-60); ?size, without
  // ?snippets, an actions snippet holding only a PageSize (sizes 10, 25 and 50), as the docs place it (THEME-60);
  // ?wide, 12 columns whose labels are 30 characters long (THEME-59); ?mark, the class app-mark on r1's row and on
  // r2's Name cell, through rowClass and cellClass (THEME-11); ?token, likewise the class app-token (PRD-D9);
  // ?resizable, the columns resizable (COL-21), Code 200 px wide, each next column state applied (THEME-58); ?chooser,
  // the columns Id, Name and Code, all sortable and resizable, each next column state applied, so the chooser opens
  // (THEME-16); ?placeholder, the message `searchPlaceholder` "Name or id", for the search field of ?controls
  // (THEME-66); ?compact, the `density` `'compact'` (COL-13)
  interface Item {
    id: string;
    name: string;
    code?: string;
  }
  const params = new URLSearchParams(location.search);
  const count = Number(params.get("rows") ?? 2);
  const rowheader = params.has("rowheader");
  const rows: Item[] = rowheader
    ? [
        { id: "r1", name: "Beta", code: "B-2" },
        { id: "r2", name: "alpha", code: "A-1" },
      ]
    : Array.from({ length: count }, (_, index) => ({
        id: `r${index + 1}`,
        name: `Item ${index + 1}`,
      }));
  const columns: DataTableColumn<Item>[] = [
    { id: "id", label: "Id", value: ({ row }) => row.id },
    { id: "name", label: "Name", value: ({ row }) => row.name },
  ];
  const wide: DataTableColumn<Item>[] = Array.from({ length: 12 }, (_, n) => ({
    id: `c${n}`,
    label: `Column ${String(n).padStart(2, "0")} with a long label`.padEnd(
      30,
      ".",
    ),
    value: ({ row }) => row.id,
  }));
  const snippets = params.has("snippets");
  const nothing = () => undefined;
  const controls = params.has("controls");
  const shown: DataTableColumn<Item>[] = controls
    ? [
        { ...columns[0], sortable: ["asc", "desc"], filter: { kind: "text" } },
        {
          ...columns[1],
          sortable: ["asc", "desc"],
          filter: {
            kind: "categorical",
            options: [{ value: "a", label: "Active" }],
          },
        },
      ]
    : columns;
  const filters: DataTableProps<Item>["filters"] = controls
    ? {
        id: { kind: "text", text: "r" },
        name: { kind: "categorical", selected: ["a"] },
      }
    : null;
  const chooser = params.has("chooser");
  const ifControls =
    controls || chooser || params.has("align") ? nothing : undefined;
  const status: DataTableProps<Item>["status"] = params.has("failed")
    ? "failed"
    : params.has("loading")
      ? "loading"
      : "ready";
  const getRowId = ({ row }: { row: Item }): string => row.id;
  const hook = params.has("mark")
    ? "app-mark"
    : params.has("token")
      ? "app-token"
      : undefined;
  const rowClass = ({ row }: { row: Item }) =>
    row.id === "r1" ? hook : undefined;
  const cellClass = ({ row, column }: { row: Item; column: { id: string } }) =>
    row.id === "r2" && column.id === "name" ? hook : undefined;
  const align = params.get("align");
  const GIVEN: Record<string, object> = {
    absent: {},
    null: { align: null },
    undefined: { align: undefined },
  };
  const resizable = params.has("resizable") || chooser;
  let columnState = $state.raw<DataTableColumnState | undefined>(
    resizable ? { hidden: [], widths: { code: 200 } } : undefined,
  );
  const code = {
    id: "code",
    label: "Code",
    value: getRowId,
    filter: { kind: "text" },
    ...(Object.hasOwn(GIVEN, align ?? "") ? GIVEN[align ?? ""] : { align }),
  } as DataTableColumn<Item>;
  const alignGiven = (
    align === null ? {} : Object.hasOwn(GIVEN, align) ? GIVEN[align] : { align }
  ) as Partial<DataTableColumn<Item>>;
  const withRowHeader: DataTableColumn<Item>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      rowHeader: true,
      ...alignGiven,
    },
    {
      id: "code",
      label: "Code",
      value: ({ row }) => row.code ?? "",
      ...alignGiven,
    },
  ] as DataTableColumn<Item>[];
  const three: DataTableColumn<Item>[] = [
    columns[0],
    columns[1],
    { id: "code", label: "Code", value: getRowId },
  ].map((column) => ({ ...column, sortable: ["asc", "desc"] }));
</script>

{#snippet heading()}<h2>Orders</h2>{/snippet}
{#snippet actions()}<button type="button">Export</button><a href="#help">
    Help
  </a><span> Hint </span><label>
    Size <select><option>10</option></select>
  </label><input aria-label="Note" />{/snippet}

{#snippet size()}<PageSize
    limit={10}
    sizes={[10, 25, 50]}
    onsize={nothing}
  />{/snippet}

{#snippet table(caption: string, regionLabel: string)}
  <DataTable
    {rows}
    columns={rowheader
      ? withRowHeader
      : params.has("wide")
        ? wide
        : chooser
          ? three
          : align === null
            ? shown
            : [columns[1], code]}
    heading={snippets ? heading : undefined}
    actions={snippets ? actions : params.has("size") ? size : undefined}
    {getRowId}
    {caption}
    {regionLabel}
    {status}
    {filters}
    onfilters={ifControls}
    onreset={ifControls}
    onsort={ifControls}
    onsearch={ifControls}
    onretry={status === "failed" ? nothing : undefined}
    oncancel={status === "loading" ? nothing : undefined}
    {rowClass}
    {cellClass}
    messages={params.has("placeholder")
      ? { searchPlaceholder: "Name or id" }
      : undefined}
    {columnState}
    density={params.has("compact") ? "compact" : "normal"}
    oncolumnstate={resizable
      ? (next: DataTableColumnState) => (columnState = next)
      : undefined}
  />
{/snippet}

{#if params.has("app")}
  <div class="app">{@render table("Orders", "Orders table")}</div>
  {@render table("Other", "Other table")}
{:else}
  {@render table("Orders", "Orders table")}
{/if}
{#if params.has("pager")}
  <Pagination
    label="Pages"
    offset={0}
    limit={10}
    total={25}
    sizes={[10, 25]}
    onpage={nothing}
    onsize={nothing}
  />
{/if}
