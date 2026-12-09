<script lang="ts">
  import {
    DataTable,
    Pagination,
    type DataTableColumn,
    type DataTableFilterState,
    type DataTableSortEntry,
  } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import { syntheticRows, type Person } from "./dataset.ts";

  // PRD-P4's local reference page (spec/local.md section 8, LOCAL-47, LOCAL-48): the local data source over 10,000 rows
  // of the site's dataset (`?rows=100000`: 100,000), all 16 fields as columns, pages of 1000 rows, Name sortable,
  // Department filtered by its 8 values, and the pager. A test presses Next page or Previous page, Name, or a
  // Department option.
  // `?plant=page|sort|filter&ms=<n>` adds n ms of busy work once per measured action (PRD-P4's planted slowdowns): to
  // the first cell value read after the source is given a page change, a sort or a filter, as an application's own
  // handler would before it passes the change on.
  const params = new URLSearchParams(location.search);
  const plant = params.get("plant");
  const ms = Number(params.get("ms") ?? 0);
  // Set by the action the plant is for, spent by the first call it slows
  let armed = false;
  const busy = (): void => {
    if (!armed) return;
    armed = false;
    const end = performance.now() + ms;
    while (performance.now() < end);
  };

  const rows = syntheticRows(Number(params.get("rows") ?? 10_000));
  const KEYS = [
    "id",
    "name",
    "position",
    "office",
    "age",
    "start",
    "salary",
    "email",
    "department",
    "status",
    "team",
    "region",
    "rating",
    "extension",
    "note",
    "label",
  ] as const;
  const DEPARTMENTS = [
    "Engineering",
    "Finance",
    "Legal",
    "Marketing",
    "Operations",
    "Research",
    "Sales",
    "Support",
  ];
  const columns: DataTableColumn<Person>[] = KEYS.map((key) => ({
    id: key,
    label: key[0].toUpperCase() + key.slice(1),
    value: ({ row }) => {
      busy();
      return String(row[key]);
    },
    ...(key === "name" && { sortable: ["asc", "desc"] }),
    ...(key === "department" && {
      filter: {
        kind: "categorical",
        options: DEPARTMENTS.map((value) => ({ value, label: value })),
      },
    }),
  }));
  const source = createLocalSource<Person>({
    rows: () => rows,
    columns: Object.fromEntries(KEYS.map((key) => [key, {}])),
    locale: "en",
    query: { limit: 1000 },
  });
  const getRowId = ({ row }: { row: Person }): string => row.id;
  const onsort = (sort: DataTableSortEntry[]): void => {
    armed = plant === "sort";
    source.table.onsort(sort);
  };
  const onfilters = (
    filters: Readonly<Record<string, DataTableFilterState>>,
  ): void => {
    armed = plant === "filter";
    source.table.onfilters(filters);
  };
  const onpage = (offset: number): void => {
    armed = plant === "page";
    source.pager?.onpage(offset);
  };
</script>

<main>
  <DataTable
    rows={source.table.rows}
    {columns}
    {getRowId}
    caption="People"
    regionLabel="People table"
    status={source.table.status}
    sort={source.table.sort}
    {onsort}
    filters={source.table.filters}
    {onfilters}
  />
  {#if source.pager}
    <Pagination
      offset={source.pager.offset}
      limit={source.pager.limit}
      total={source.pager.total}
      unfilteredTotal={source.pager.unfilteredTotal}
      {onpage}
      label="People pages"
    />
  {/if}
</main>
