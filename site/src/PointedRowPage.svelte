<script lang="ts">
  import {
    DataTable,
    type DataTableColumn,
    type DataTableProps,
    type DataTableSortEntry,
  } from "@coding_doc/sveltedt";

  // The page of the real-browser tests of the row pointed at (#1802): five rows r1 to r5, the columns Name (sticky),
  // Code (sorted) and Open (a button "Open <row>"), and a details row that holds a table of its own with the row n1.
  // Each call of `onpointrow` is added to the text of the output "Rows reported" ("Inner rows reported" for the table
  // in a details row), so a test reads every call there was, in order. A test changes the table through
  // window.__table.set: `ids` the rows, `selected` the ids of the selected rows (null: no selection), and `more` any
  // other prop that can be written as data. `?follow` gives the Name column a class made from the row last reported, as an
  // application does whose columns depend on the row pointed at
  interface Item {
    id: string;
  }
  interface Page {
    ids: string[];
    selected: string[] | null;
    more: Partial<DataTableProps<Item>>;
  }
  const page = $state<Page>({
    ids: ["r1", "r2", "r3", "r4", "r5"],
    selected: null,
    more: {},
  });
  Object.assign(window, {
    __table: {
      set: (next: Partial<Page>): void => {
        for (const key of Object.keys(next))
          if (!(key in page)) throw new Error(`unknown prop ${key}`);
        Object.assign(page, next);
      },
    },
  });
  const calls = $state<string[]>([]);
  const innerCalls = $state<string[]>([]);

  // New objects at every change of `ids`, as a new answer brings them
  const rows: Item[] = $derived(page.ids.map((id) => ({ id })));
  const getRowId = ({ row }: { row: Item }): string => row.id;
  const name: DataTableColumn<Item> = {
    id: "name",
    label: "Name",
    value: ({ row }) => `Item ${row.id}`,
  };
  const follows = new URLSearchParams(location.search).has("follow");
  const others: DataTableColumn<Item>[] = [
    {
      id: "code",
      label: "Code",
      sortable: ["asc", "desc"],
      value: ({ row }) => `Code ${row.id}`,
    },
    { id: "open", label: "Open", cell: open },
  ];
  // With `?follow` the first column's class names the row reported last
  const columns: DataTableColumn<Item>[] = $derived([
    {
      ...name,
      sticky: true,
      class: follows ? `at-${calls.at(-1)}` : null,
    },
    ...others,
  ]);
  const sort: DataTableSortEntry[] = [{ id: "code", direction: "asc" }];
  const ignore = (): void => {};
  const selection = $derived.by(() => {
    const selected = page.selected;
    return selected === null
      ? {}
      : {
          selection: {
            isSelected: ({ row }: { row: Item }) => selected.includes(row.id),
            name: ({ row }: { row: Item }) => `Select ${row.id}`,
          },
          onselectrow: ignore,
          onselectpage: ignore,
        };
  });
</script>

{#snippet open({ row }: { readonly row: Item })}<button type="button">
    Open {row.id}
  </button>{/snippet}

{#snippet detail({ row }: { readonly row: Item })}
  <p>More about {row.id}</p>
  <DataTable
    rows={[{ id: "n1" }]}
    columns={[name, { id: "open", label: "Open", cell: open }]}
    {getRowId}
    caption="Parts"
    regionLabel="Parts table"
    onpointrow={(id: string | number | null) => innerCalls.push(String(id))}
  />
{/snippet}

<main>
  <h1>Pointed row</h1>
  <DataTable
    {rows}
    {columns}
    {getRowId}
    caption="Items"
    regionLabel="Items table"
    {sort}
    onsort={ignore}
    orderColumn
    {detail}
    detailName={({ row }: { row: Item }) => `Details for ${row.id}`}
    onexpand={ignore}
    onpointrow={(id: string | number | null) => calls.push(String(id))}
    {...selection}
    {...page.more}
  />
  <!-- After the table, so a call moves no row -->
  <output aria-label="Rows reported">{calls.join(" ")}</output>
  <output aria-label="Inner rows reported">{innerCalls.join(" ")}</output>
</main>
