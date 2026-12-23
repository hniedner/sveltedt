<script lang="ts">
  // RND-05's fixture: rows of one of two kinds, and snippets declared in markup that read only customers. `kind`
  // "customer" changes the rows and, of the props that draw them, the one `reads` names, in one change
  import DataTable from "../src/lib/DataTable.svelte";

  interface Kind {
    order?: { id: string };
    customer?: { id: string };
  }
  const {
    kind,
    reads,
  }: { kind: "order" | "customer"; reads: "cell" | "detail" | "getRowId" } =
    $props();
  const idOf = ({ row }: { row: Kind }): string =>
    (row.order ?? row.customer)!.id;
  const customerId = ({ row }: { row: Kind }): string => row.customer!.id;
  const swapped = $derived(kind === "customer" ? reads : null);
  const rows: Kind[] = $derived([{ [kind]: { id: kind } }]);
</script>

{#snippet customer({ row }: { readonly row: Kind })}
  {@const { id } = row.customer!}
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
  detail={swapped === "detail" ? customer : more}
  detailName={idOf}
  expanded={[kind]}
  onexpand={() => {}}
  caption="Orders"
  regionLabel="Orders table"
/>
