<script lang="ts">
  // A table whose application hands on what a server's JSON holds, unread: in a column shown, searched, filtered and
  // sorted by the local source, in the choices of a filter, and in the names of the rows' boxes and details buttons
  import { createLocalSource } from "../src/lib/local/index.ts";
  import DataTable from "../src/lib/DataTable.svelte";
  import type { LocalColumn } from "../src/lib/local/query.ts";
  import type { LocalSource } from "../src/lib/local/index.ts";
  import type { DataTableColumn } from "../src/lib/types.ts";
  import type { JsonRow } from "./json-values.ts";

  interface Props {
    rows: JsonRow[];
    type: LocalColumn<JsonRow>["type"];
    shownSearch: boolean;
    onerror: (error: unknown) => void;
    onsource: (source: LocalSource<JsonRow>) => void;
  }
  const props: Props = $props();
  const text = (value: unknown): string => value as string;
  const read = ({ row }: { row: JsonRow }): string => text(row.v);
  const columns: DataTableColumn<JsonRow>[] = $derived([
    {
      id: "v",
      label: "Value",
      value: read,
      sortable: ["asc", "desc"],
      filter: {
        kind: "categorical",
        options: props.rows.map(({ v }: JsonRow) => ({
          value: text(v),
          label: text(v),
        })),
        emptyOption: true,
      },
    },
    {
      id: "t",
      label: "Text",
      value: read,
      filter: { kind: "text" },
    },
  ]);
  // Read once, at creation, as an application gives them
  const source = (() => {
    const { type, shownSearch, onerror } = props;
    return createLocalSource<JsonRow>({
      rows: () => props.rows,
      columns: {
        v: type === undefined ? {} : { type },
        t: { value: read },
      },
      ...(shownSearch && {
        tableColumns: [
          { id: "v", value: read },
          { id: "t", value: read },
        ],
      }),
      locale: "en",
      query: { limit: 10 },
      onerror,
    });
  })();
  (() => props.onsource(source))();
</script>

<DataTable
  {...source.table}
  {columns}
  getRowId={({ row }: { row: JsonRow }) => row.id}
  selection={{
    isSelected: () => false,
    name: read,
  }}
  onselectrow={() => {}}
  onselectpage={() => {}}
  detailName={read}
  onexpand={() => {}}
  rowClass={read}
  cellClass={read}
  caption="Rows"
  regionLabel="Rows table"
>
  {#snippet detail({ row }: { row: JsonRow })}{row.id}{/snippet}
</DataTable>
