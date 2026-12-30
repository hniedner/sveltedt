<script lang="ts">
  // RND-05's fixture: rows of one of two kinds, and snippets declared in markup that read only customers. `kind`
  // "customer" changes the rows and, of the props that draw them, the one `reads` names, in one change. For "first
  // detail" and "first selection" the table has no detail before, and that change gives the prop
  import DataTable from "../src/lib/DataTable.svelte";

  interface Kind {
    order?: { id: string };
    customer?: { id: string };
  }
  const {
    kind,
    reads,
  }: {
    kind: "order" | "customer";
    reads: "cell" | "detail" | "getRowId" | "first detail" | "first selection";
  } = $props();
  const idOf = ({ row }: { row: Kind }): string =>
    (row.order ?? row.customer)!.id;
  const customerId = ({ row }: { row: Kind }): string => row.customer!.id;
  const swapped = $derived(kind === "customer" ? reads : null);
  const rows: Kind[] = $derived([{ [kind]: { id: kind } }]);
</script>

{#snippet customer({ row }: { readonly row: Kind })}
  {const { id } = $derived(row.customer!)}
  {#if id}<b>Customer {id}</b>{/if}
{/snippet}

{#snippet more()}<b>More</b>{/snippet}

<DataTable
  {rows}
  columns={[
    {
      id: "id",
      label: "Id",
      value: idOf,
      ...(swapped === "cell" ? { cell: customer } : {}),
    },
  ]}
  getRowId={swapped === "getRowId" ? customerId : idOf}
  detail={swapped === "detail" || swapped === "first detail"
    ? customer
    : reads.startsWith("first")
      ? undefined
      : more}
  detailName={swapped === "first detail" ? customerId : idOf}
  selection={swapped === "first selection"
    ? { isSelected: () => false, name: customerId }
    : undefined}
  onselectrow={() => {}}
  onselectpage={() => {}}
  expanded={[kind]}
  onexpand={() => {}}
  caption="Orders"
  regionLabel="Orders table"
/>
