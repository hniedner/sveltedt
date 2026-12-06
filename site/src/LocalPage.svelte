<script lang="ts">
  import {
    DataTable,
    PageSize,
    Pagination,
    type DataTableColumn,
    type DataTableColumnState,
  } from "@coding_doc/sveltedt";
  import { createLocalSource } from "@coding_doc/sveltedt/local";
  import { items, type Item } from "./items.ts";

  // The local data source over the page's items (spec/site.md, section 11): it sorts, filters, searches and pages them
  // in the browser, with the same table and pager props as the connection helper and no request
  const amount = (row: Item): string => row.amount.toFixed(2);
  const columns: DataTableColumn<Item>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
      filter: { kind: "text" },
    },
    {
      id: "region",
      label: "Region",
      value: ({ row }) => row.region,
      sortable: ["asc", "desc"],
      filter: {
        kind: "categorical",
        options: ["North", "South", "East", "West"].map((region) => ({
          value: region,
          label: region,
        })),
        emptyOption: true,
      },
    },
    {
      id: "amount",
      label: "Amount",
      value: ({ row }) => amount(row),
      sortable: ["asc", "desc"],
      align: "end",
    },
  ];
  const source = createLocalSource<Item>({
    rows: () => items,
    // The search matches the amount as the cell shows it ("12.50"), not the number's own text ("12.5")
    columns: {
      name: {},
      region: {},
      amount: { filterValue: ({ row }) => amount(row) },
    },
    locale: "en",
    query: { limit: 10 },
  });
  const getRowId = ({ row }: { row: Item }): string => row.id;
  // The page's column state, which the chooser's presses replace, as an application stores its user's choice (LPAGE-07)
  let columnState = $state.raw<DataTableColumnState>({ hidden: [] });
  // Classes from the item, as Tailwind utilities from the page's own source (LPAGE-06): an item with no region marks
  // its row, an amount of 250 or more its Amount cell
  const rowClass = ({ row }: { row: Item }): string | undefined =>
    row.region === "" ? "bg-amber-100" : undefined;
  const cellClass = ({
    row,
    column,
  }: {
    row: Item;
    column: DataTableColumn<Item>;
  }): string | undefined =>
    column.id === "amount" && row.amount >= 250 ? "font-bold" : undefined;
</script>

<!-- The rows-per-page select at the start of the line above the table (PRD-B9), once the pager props are given -->
{#snippet size()}{#if source.pager}<PageSize
      limit={source.pager.limit}
      sizes={[5, 10, 25]}
      onsize={source.pager.onsize}
    />{/if}{/snippet}

<main>
  <h1>Local data</h1>
  <DataTable
    rows={source.table.rows}
    {columns}
    {getRowId}
    {rowClass}
    {cellClass}
    caption="Items"
    regionLabel="Items table"
    status={source.table.status}
    busy={source.table.busy}
    searchDelay={source.table.searchDelay}
    sort={source.table.sort}
    onsort={source.table.onsort}
    search={source.table.search}
    onsearch={source.table.onsearch}
    filters={source.table.filters}
    onfilter={source.table.onfilter}
    onclearfilter={source.table.onclearfilter}
    onclearfilters={source.table.onclearfilters}
    onreset={source.table.onreset}
    {columnState}
    oncolumnstate={(next: DataTableColumnState) => (columnState = next)}
    actions={size}
  />
  {#if source.pager}
    <Pagination
      offset={source.pager.offset}
      limit={source.pager.limit}
      total={source.pager.total}
      unfilteredTotal={source.pager.unfilteredTotal}
      onpage={source.pager.onpage}
      label="Items pages"
    />
  {/if}
</main>
