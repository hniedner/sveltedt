<script lang="ts">
  // The probe of the local source's tests (Layer): it calls createLocalSource in its script,
  // as an application's component does, with `rows` reading its own list, and renders DataTable with the table props
  // and, while the source gives a pager, Pagination with the pager props. The test replaces the list through
  // `setRows`, makes `rows` run again with the same list through `touch`, and reaches the source through `source`.
  // `oncreate` writes a query in the script, after creation; `follow` gives the query an `$effect` writes; `inEffect`
  // is handed the source by an `$effect`; `watch` is called by an `$effect` that reads the query.
  import { untrack } from "svelte";
  import DataTable from "../src/lib/DataTable.svelte";
  import Pagination from "../src/lib/Pagination.svelte";
  import { createLocalSource } from "../src/lib/local/index.ts";
  import type { DataTableColumn } from "../src/lib/types.ts";
  import type { LocalSource } from "../src/lib/local/index.ts";
  import type { ProbeOptions, ProbeRow } from "./local-probe.ts";

  type Row = ProbeRow;
  const {
    initial,
    deep = false,
    options = {},
  }: {
    initial: Row[];
    // The list is a deeply reactive `$state` list, as LOCAL-41 has it; otherwise a `$state.raw` list
    deep?: boolean;
    options?: ProbeOptions;
  } = $props();
  const given = untrack(() => ({ initial, deep, options }));

  let raw = $state.raw<readonly Row[]>(given.initial);
  const proxied = $state<Row[]>(given.initial);
  let touched = $state(0);
  // Each failure `onerror` receives, as an application's own handler would keep it
  const failures = $state<unknown[]>([]);
  let calls = 0;
  const { onerror: handler } = given.options;
  const onerror =
    handler === undefined
      ? undefined
      : (error: unknown): void => {
          calls += 1;
          failures.push(error);
          handler(error);
        };

  const created = createLocalSource<Row>({
    rows: () => {
      void touched;
      const list = given.deep ? proxied : raw;
      return given.options.rows?.(list) ?? list;
    },
    columns: given.options.columns ?? {
      id: {},
      obj: { value: () => () => 0, searchable: false },
    },
    locale: given.options.locale ?? "en",
    // A query given as null reaches the source as null
    query: "query" in given.options ? given.options.query! : { limit: 10 },
    onerror,
    maxTime: given.options.maxTime,
    // Given only by the LOCAL-61 rows; absent otherwise
    tableColumns: given.options.tableColumns,
  });
  // How many times `onerror` ran by the time the source was returned
  const callsAtCreation = calls;
  // A write in the script, after creation, and one in an effect (LOCAL-53 to LOCAL-56)
  untrack(() => given.options.oncreate?.(created));
  const { follow, inEffect, watch } = given.options;
  $effect(() => {
    if (follow) created.query = follow();
  });
  $effect(() => inEffect?.(created));
  // An effect that reads the query, as a page copying it to its address does
  $effect(() => {
    if (watch) watch(created.query);
  });

  export const source = (): LocalSource<Row> => created;
  export const afterCreation = (): number => callsAtCreation;
  export const setRows = (list: readonly Row[]): void => {
    raw = list;
  };
  export const touch = (): void => {
    touched += 1;
  };
  export const push = (row: Row): void => {
    proxied.push(row);
  };

  const columns: DataTableColumn<Row>[] = [
    {
      id: "id",
      label: "Id",
      value: ({ row }) => String(row.id),
      sortable: ["asc", "desc"],
      filter: { kind: "text" },
    },
    {
      id: "obj",
      label: "Obj",
      value: () => "",
      sortable: ["asc", "desc"],
    },
  ];
  const getRowId = ({ row }: { row: Row }): string => String(row.id);
</script>

<DataTable
  {...created.table}
  {columns}
  {getRowId}
  caption="Rows"
  regionLabel="Rows table"
/>
{#if created.pager}
  <Pagination
    offset={created.pager.offset}
    limit={created.pager.limit}
    total={created.pager.total}
    unfilteredTotal={created.pager.unfilteredTotal}
    onpage={created.pager.onpage}
    sizes={[5, 10, 25, 50]}
    onsize={created.pager.onsize}
    label="Rows pages"
  />
{/if}
<output data-testid="failures">{failures.length}</output>
<output data-testid="length">{proxied.length}</output>
