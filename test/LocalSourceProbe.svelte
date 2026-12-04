<script lang="ts">
  // The probe of the local source's tests (spec/local.md, section 7, Layer): it calls createLocalSource in its script,
  // as an application's component does, with `rows` reading its own list, and renders DataTable with the table props
  // and, while the source gives a pager, Pagination with the pager props. The test replaces the list through
  // `setRows`, makes `rows` run again with the same list through `touch`, and reaches the source through `source`.
  import { untrack } from "svelte";
  import DataTable from "../src/lib/DataTable.svelte";
  import Pagination from "../src/lib/Pagination.svelte";
  import { createLocalSource } from "../src/lib/local/source.svelte.ts";
  import type { LocalSource } from "../src/lib/local/source.svelte.ts";
  import type { DataTableColumn } from "../src/lib/types.ts";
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
    columns: { id: {}, obj: { value: () => ({}), searchable: false } },
    locale: given.options.locale ?? "en",
    query: given.options.query ?? { limit: 10 },
    onerror,
  });
  // How many times `onerror` ran by the time the source was returned
  const callsAtCreation = calls;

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
  rows={created.table.rows}
  {columns}
  {getRowId}
  caption="Rows"
  regionLabel="Rows table"
  status={created.table.status}
  busy={created.table.busy}
  searchDelay={created.table.searchDelay}
  sort={created.table.sort}
  onsort={created.table.onsort}
  filters={created.table.filters}
  onfilter={created.table.onfilter}
  onclearfilter={created.table.onclearfilter}
  onclearfilters={created.table.onclearfilters}
  search={created.table.search}
  onsearch={created.table.onsearch}
  onreset={created.table.onreset}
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
