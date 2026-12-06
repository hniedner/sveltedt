<script lang="ts">
  // The probe of LOCAL-43 (spec/local.md): rows that arrive later, in the pattern of docs/guides/local-rows.md. The rows
  // start as an empty list; until the test's `load` settles the page passes `DataTable` the `status` `'loading'` and
  // shows no pager, then the source's own status and pager once the rows are there, or `'failed'` when `load` rejects.
  import { onMount, untrack } from "svelte";
  import DataTable from "../src/lib/DataTable.svelte";
  import Pagination from "../src/lib/Pagination.svelte";
  import { createLocalSource } from "../src/lib/local/index.ts";
  import type { DataTableColumn } from "../src/lib/types.ts";
  import type { ProbeRow as Row } from "./local-probe.ts";

  const {
    load,
    onerror,
  }: {
    load: () => Promise<Row[]>;
    onerror: (error: unknown) => void;
  } = $props();

  let rows = $state.raw<Row[]>([]);
  let fetched = $state<"loading" | "failed" | "done">("loading");
  onMount(() => {
    untrack(load).then(
      (list) => {
        rows = list;
        fetched = "done";
      },
      () => {
        fetched = "failed";
      },
    );
  });

  const source = createLocalSource<Row>({
    rows: () => rows,
    columns: { id: {} },
    locale: "en",
    query: { limit: 10 },
    onerror: (error) => {
      untrack(() => onerror)(error);
    },
  });

  const columns: DataTableColumn<Row>[] = [
    { id: "id", label: "Id", value: ({ row }) => String(row.id) },
  ];
  const getRowId = ({ row }: { row: Row }): string => String(row.id);
</script>

<DataTable
  {...source.table}
  {columns}
  {getRowId}
  caption="Rows"
  regionLabel="Rows table"
  status={fetched === "done" ? source.table.status : fetched}
/>
{#if fetched === "done" && source.pager}
  <Pagination {...source.pager} label="Rows pages" />
{/if}
