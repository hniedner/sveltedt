<script lang="ts">
  // The footer statements' fixture: the columns Name, Code and Date over r1 and r2, with the footers a test gives as
  // plain data (so the same props also go through the server renderer) and the footer snippets declared in markup, as
  // a consumer writes them. `footers` is each column's `footer`, as given (a test passes what a plain JavaScript
  // caller might);
  // `snippets` lists the columns whose footer is the snippet `total`, which renders <strong>2 codes</strong>; `identity`
  // adds to it the id of the given column it got, or "another column" for an object not given; `extra` adds props to a column (class, align, headerClass);
  // `withBox` adds `selection` (the box column), `withDetails` adds `detail` (the details column); every other prop
  // passes through to the table (FTR-01)
  import DataTable from "../src/lib/DataTable.svelte";
  import type { DataTableColumn, DataTableProps } from "../src/lib/types.ts";

  interface Item {
    id: string;
    name: string;
    code: string;
    date: string;
  }

  const {
    footers = {},
    snippets = [],
    identity = false,
    extra = {},
    withBox = false,
    withDetails = false,
    ...rest
  }: {
    footers?: Partial<Record<"name" | "code" | "date", unknown>>;
    snippets?: readonly ("name" | "code" | "date")[];
    identity?: boolean;
    extra?: Partial<Record<"name" | "code" | "date", Record<string, unknown>>>;
    withBox?: boolean;
    withDetails?: boolean;
  } & Partial<DataTableProps<Item>> = $props();

  const rows: Item[] = [
    { id: "r1", name: "Beta", code: "B-2", date: "2026-01-02" },
    { id: "r2", name: "alpha", code: "A-1", date: "2026-01-01" },
  ];
  type Id = "name" | "code" | "date";
  const labels: Record<Id, string> = {
    name: "Name",
    code: "Code",
    date: "Date",
  };
  const columns: DataTableColumn<Item>[] = $derived(
    (["name", "code", "date"] as const).map((id) => {
      const footer = snippets.includes(id) ? total : footers[id];
      return {
        id,
        label: labels[id],
        value: ({ row }: { row: Item }) => row[id],
        // Cast: FTR-06 passes footers the type refuses, as an untyped caller might
        ...(footer === undefined && !(id in footers)
          ? {}
          : { footer: footer as DataTableColumn<Item>["footer"] }),
        ...extra[id],
      };
    }),
  );
  const getRowId = ({ row }: { row: Item }): string => row.id;
</script>

{#snippet total({ column }: { readonly column: DataTableColumn<Item> })}
  <strong>2 codes</strong>
  {#if identity}
    <span>
      {columns.includes(column) ? column.id : "another column"}
    </span>
  {/if}
{/snippet}

{#snippet detail({ row }: { readonly row: Item })}
  <p>More about {row.name}</p>
{/snippet}

<DataTable
  {rows}
  {columns}
  {getRowId}
  caption="Orders"
  regionLabel="Orders table"
  selection={withBox
    ? {
        isSelected: () => false,
        name: ({ row }: { row: Item }) => "Select row " + row.name,
      }
    : undefined}
  onselectrow={withBox ? () => {} : undefined}
  onselectpage={withBox ? () => {} : undefined}
  detail={withDetails ? detail : undefined}
  detailName={withDetails
    ? ({ row }: { row: Item }) => "Details for " + row.name
    : undefined}
  expanded={withDetails ? [] : undefined}
  onexpand={withDetails ? () => {} : undefined}
  {...rest}
/>
