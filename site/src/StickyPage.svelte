<script lang="ts">
  import {
    DataTable,
    type DataTableColumn,
    type DataTableSortEntry,
  } from "@coding_doc/sveltedt";

  // The page of the real-browser sticky tests (spec/table.md section 14): 200 rows and the columns Name (sortable,
  // `onsort` passed), Code and Date, each Date cell holding the link "Go <row>". The document scrolls: the page sets no
  // overflow on any ancestor of the table. Views by URL parameter:
  //   ?stickyHeader     `stickyHeader` on from the mount
  //   ?stickyTop=48     `stickyTop` (CSS px; not given: the table's default)
  //   ?bar              a fixed element of `stickyTop` px at the viewport top, above the table in paint order
  //   ?cols=30          30 columns, the 27 after Date holding a 150 px wide text (STK-09)
  //   ?due              a positioned element "Due" after each link (STK-16)
  //   ?tokens=light     the example token set, `light` or `dark`; not given: no token defined
  // The button "Turn on stickyHeader", outside the table, turns `stickyHeader` on after the mount, and "Set stickyTop to
  // 250" sets `stickyTop` to 250 after it (the bar follows); "Before the table" is the focusable element just before the
  // table.
  interface Item {
    id: string;
    name: string;
    code: string;
    date: string;
  }
  const params = new URLSearchParams(location.search);
  const tokens = params.get("tokens");
  if (tokens === "light" || tokens === "dark")
    document.documentElement.dataset.theme = tokens;

  let stickyHeader = $state(params.has("stickyHeader"));
  let stickyTop = $state(
    params.has("stickyTop") ? Number(params.get("stickyTop")) : undefined,
  );
  const wide = Number(params.get("cols") ?? 3);
  const due = params.has("due");

  const rows: Item[] = Array.from({ length: 200 }, (_, index) => {
    const n = String(index + 1).padStart(3, "0");
    return {
      id: `r${n}`,
      name: `Row ${n}`,
      code: `C-${n}`,
      date: `2026-01-${String((index % 28) + 1).padStart(2, "0")}`,
    };
  });
  const getRowId = ({ row }: { row: Item }): string => row.id;
  const columns: DataTableColumn<Item>[] = [
    {
      id: "name",
      label: "Name",
      value: ({ row }) => row.name,
      sortable: ["asc", "desc"],
    },
    { id: "code", label: "Code", value: ({ row }) => row.code },
    { id: "date", label: "Date", cell: go },
    ...Array.from({ length: Math.max(wide - 3, 0) }, (_, index) => {
      const label = `Column ${String(index + 4).padStart(2, "0")}`;
      return { id: `c${index + 4}`, label, cell: text };
    }),
  ];
  const sorts: DataTableSortEntry[][] = [];
  Object.assign(window, { __sorts: sorts });

  // The table's props the page may give, passed as one spread: `stickyHeader` and `stickyTop` are the props of this
  // statement group
  const sticky = $derived({ stickyHeader, stickyTop });

  // The bar's and the spacer's height, written through the CSSOM: the policy refuses a style attribute
  let bar = $state<HTMLElement>();
  let spacer = $state<HTMLElement>();
  $effect(() => {
    for (const element of [bar, spacer])
      element?.style.setProperty("height", `${stickyTop ?? 0}px`);
  });
</script>

{#snippet go({ row }: { readonly row: Item })}
  <a href="#go-{row.id}">Go {row.name}</a>{#if due}<span class="due">
      Due
    </span>{/if}
{/snippet}

{#snippet text({ row }: { readonly row: Item })}
  <span class="w150">{row.name} text</span>
{/snippet}

{#if params.has("bar")}
  <div class="bar" bind:this={bar}>Bar</div>
  <div class="bar-spacer" bind:this={spacer}></div>
{/if}
<main>
  <h1>Sticky header</h1>
  <button type="button" onclick={() => (stickyHeader = true)}>
    Turn on stickyHeader
  </button>
  <button type="button" onclick={() => (stickyTop = 250)}>
    Set stickyTop to 250
  </button>
  <button type="button">Before the table</button>
  <DataTable
    {rows}
    {columns}
    {getRowId}
    caption="Items"
    regionLabel="Items table"
    onsort={(next: DataTableSortEntry[]) => sorts.push(next)}
    {...sticky}
  />
</main>
