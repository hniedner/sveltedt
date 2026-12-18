<script lang="ts">
  // The controls of PRD-T11 (a) in the Tailwind 4 app with Preflight, as the test site's host pages render them
  // (site/src/HostPage.svelte), for host.spec.ts's Tailwind host: two rows in the table "Orders"; ?controls, Id and
  // Name sortable and filtered (text, categorical) with both filters applied, "Reset table" and the search field;
  // ?failed, "Try again"; ?loading, loading with `oncancel`; ?pager, a Pagination beside the table; ?chooser, the
  // columns Id, Name and Code, all sortable and resizable, each next column state applied, so the chooser opens
  import { page } from "$app/state";
  import { DataTable, Pagination } from "@coding_doc/sveltedt";
  import type {
    DataTableColumn,
    DataTableColumnState,
    DataTableProps,
  } from "@coding_doc/sveltedt";

  interface Item {
    id: string;
    name: string;
  }
  const params = page.url.searchParams;
  const rows: Item[] = [
    { id: "r1", name: "Item 1" },
    { id: "r2", name: "Item 2" },
  ];
  const getRowId = ({ row }: { row: Item }): string => row.id;
  const nothing = () => undefined;
  const controls = params.has("controls");
  const chooser = params.has("chooser");
  const id: DataTableColumn<Item> = {
    id: "id",
    label: "Id",
    value: getRowId,
  };
  const name: DataTableColumn<Item> = {
    id: "name",
    label: "Name",
    value: ({ row }) => row.name,
  };
  const columns: DataTableColumn<Item>[] = controls
    ? [
        { ...id, sortable: ["asc", "desc"], filter: { kind: "text" } },
        {
          ...name,
          sortable: ["asc", "desc"],
          filter: {
            kind: "categorical",
            options: [{ value: "a", label: "Active" }],
          },
        },
      ]
    : chooser
      ? [id, name, { id: "code", label: "Code", value: getRowId }].map(
          (column) => ({ ...column, sortable: ["asc", "desc"] }),
        )
      : [id, name];
  const filters: DataTableProps<Item>["filters"] = controls
    ? {
        id: { kind: "text", text: "r" },
        name: { kind: "categorical", selected: ["a"] },
      }
    : null;
  const acting = controls || chooser ? nothing : undefined;
  const status: DataTableProps<Item>["status"] = params.has("failed")
    ? "failed"
    : params.has("loading")
      ? "loading"
      : "ready";
  let columnState = $state.raw<DataTableColumnState | undefined>(
    chooser ? { hidden: [], widths: { code: 200 } } : undefined,
  );
</script>

<DataTable
  {rows}
  {columns}
  {getRowId}
  caption="Orders"
  regionLabel="Orders table"
  {status}
  {filters}
  onfilters={acting}
  onreset={acting}
  onsort={acting}
  onsearch={acting}
  onretry={status === "failed" ? nothing : undefined}
  oncancel={status === "loading" ? nothing : undefined}
  {columnState}
  oncolumnstate={chooser
    ? (next: DataTableColumnState) => (columnState = next)
    : undefined}
/>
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
