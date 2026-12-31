<script lang="ts">
  import {
    DataTable,
    type DataTableColumn,
    type DataTableFilterOption,
    type DataTableFilterState,
    type DataTableMessages,
  } from "@coding_doc/sveltedt";

  // The page of the real-browser filter dialog tests: Name with a text filter, Status and Kind
  // with categorical ones, over synthetic rows. `?delay=`, `?enter` and `?max=` set `searchDelay`, `searchOnEnter` and
  // `maxLength` at load, `?empty` gives Status and Kind `emptyOption: true`, `?kind10` gives Kind only its first ten
  // options (FILT-52), `?longoption` gives Status a third option, one word longer than a dialog is wide (THEME-52),
  // and `?words` gives the dialog's words in German (FILT-47). `?search` gives `onsearch`, so the
  // search field shows (FILT-65 to FILT-68), and `?form` puts the table in a form with a text field "Note" and a submit
  // button "Save", whose submits are counted and go nowhere (FILT-65). A test replaces the applied filters, `search`,
  // `busy`, `status`, `statusOptions` (Status's options, #1825; null: no filter) and `count` (the number of rows) through
  // window.__table.set and reads every `onfilters`, `onsort` and `onsearch` argument from window.__calls, with `submits` and `escapes`, the Escape keys an application listener
  // on `document` received, added before the table mounts (FILT-36). `?answer` sets the applied filters to each
  // `onfilters` record at once, as an application does (FILT-24, FILT-50); without it a test answers through
  // window.__table.set, as FILT-61's waiting presses need. `?many` gives Kind 40 options (FILT-69). `hidden`, set the same
  // way, is the column state's hidden columns (FILT-50), and `order`, set too, its order of the column ids. `?stickyHeader` gives `stickyHeader` and
  // `stickyTop` 48 (STK-08). `?sticky` makes Name a sticky column.
  interface Item {
    id: string;
    name: string;
    status: string;
    kind: string;
    code: string;
  }
  const query = new URLSearchParams(location.search);
  const delay = query.get("delay");
  const max = query.get("max");
  const settings = {
    searchDelay: delay === null ? undefined : Number(delay),
    searchOnEnter: query.has("enter"),
    maxLength: max === null ? undefined : Number(max),
  };

  // `?longoption`: a synthetic address with no place to break it
  const LONG = "reconciliation.department.coordinator@example.example";
  const table = $state<{
    statusOptions: DataTableFilterOption[] | null;
    filters: Record<string, DataTableFilterState>;
    search: string;
    busy: boolean;
    status: "loading" | "ready";
    count: number;
    hidden: string[];
    order: string[] | null;
  }>({
    statusOptions: [
      { value: "active", label: "Active" },
      { value: "inactive", label: "Inactive" },
      ...(query.has("longoption") ? [{ value: "long", label: LONG }] : []),
    ],
    filters: {},
    search: "",
    busy: false,
    status: "ready",
    // `?rows=` gives that many rows at load, and `?short` a region 20 CSS px tall that scrolls (FILT-34)
    count: Number(query.get("rows") ?? 2),
    hidden: [],
    order: null,
  });
  const calls: {
    onfilters: unknown[];
    onsort: unknown[];
    onsearch: string[];
    submits: number;
    escapes: number;
  } = {
    onfilters: [],
    onsort: [],
    onsearch: [],
    submits: 0,
    escapes: 0,
  };
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") calls.escapes += 1;
  });
  Object.assign(window, {
    __calls: calls,
    __table: {
      set: (next: Partial<typeof table>): void => {
        for (const key of Object.keys(next))
          if (!(key in table)) throw new Error(`unknown prop ${key}`);
        Object.assign(table, next);
      },
    },
  });

  const rows: Item[] = $derived(
    Array.from({ length: table.count }, (_, index) => ({
      id: `r${String(index + 1)}`,
      name: `Item ${String(index + 1)}`,
      status: index % 2 === 0 ? "Active" : "Inactive",
      kind: "Alpha",
      code: `C-${String(index + 1)}`,
    })),
  );
  // Kind's options (FILT-52): k1 "Alpha" to k10 "Kappa", the Greek letter names in order, and k11 "Inactive"
  const kinds = [
    ..."Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa".split(" "),
    "Inactive",
  ].map((label, index) => ({ value: `k${String(index + 1)}`, label }));
  // `?many`: Kind's first 11 options and 29 more
  const manyKinds = [
    ...kinds,
    ...Array.from({ length: 29 }, (_, index) => ({
      value: `k${String(index + 12)}`,
      label: `Option ${String(index + 12)}`,
    })),
  ];
  // The words inside a filter dialog in another language (FILT-47)
  const german: Partial<DataTableMessages> = {
    filterDialog: (label) => `Filter für ${label}`,
    filterText: (label) => `Text für ${label}`,
    findOptions: (label) => `${label} durchsuchen`,
    noOptions: "Keine Option passt.",
    emptyOption: "(leer)",
    pressEnter: "Mit Enter anwenden.",
    textHiddenCharacter: "Der Text enthält ein verstecktes Zeichen.",
    textTooLong: (maxLength) => `Höchstens ${String(maxLength)} Zeichen.`,
  };
  const columns: DataTableColumn<Item>[] = $derived([
    {
      id: "name",
      label: "Name",
      value: ({ row }: { row: Item }) => row.name,
      sticky: query.has("sticky"),
      filter: { kind: "text" },
    },
    {
      id: "status",
      label: "Status",
      value: ({ row }: { row: Item }) => row.status,
      filter: table.statusOptions && {
        kind: "categorical",
        options: table.statusOptions,
        emptyOption: query.has("empty"),
      },
    },
    {
      id: "kind",
      label: "Kind",
      value: ({ row }: { row: Item }) => row.kind,
      filter: {
        kind: "categorical",
        options: query.has("many")
          ? manyKinds
          : kinds.slice(0, query.has("kind10") ? 10 : 11),
        emptyOption: query.has("empty"),
      },
    },
    {
      id: "code",
      label: "Code",
      value: ({ row }: { row: Item }) => row.code,
      sortable: ["asc", "desc"],
    },
  ]);
  const getRowId = ({ row }: { row: Item }): string => row.id;
</script>

{#snippet items()}
  <DataTable
    {rows}
    {columns}
    {getRowId}
    caption="Items"
    regionLabel="Items table"
    filters={table.filters}
    search={table.search}
    busy={table.busy}
    status={table.status}
    stickyHeader={query.get("stickyHeader") === "region"
      ? "region"
      : query.has("stickyHeader")}
    stickyTop={query.has("stickyHeader") ? 48 : undefined}
    onfilters={(next: Readonly<Record<string, DataTableFilterState>>) => {
      // The record keeps the applied entries, state proxies here: structuredClone throws on them
      calls.onfilters.push($state.snapshot(next));
      if (query.has("answer")) table.filters = next;
    }}
    onsort={(next) => {
      const copy: unknown = structuredClone(next);
      calls.onsort.push(copy);
    }}
    onsearch={query.has("search")
      ? (text: string) => calls.onsearch.push(text)
      : undefined}
    searchDelay={settings.searchDelay}
    searchOnEnter={settings.searchOnEnter}
    maxLength={settings.maxLength}
    messages={query.has("words") ? german : undefined}
    columnState={{
      hidden: table.hidden,
      ...(table.order && { order: table.order }),
    }}
  />
{/snippet}

<main class={[query.has("short") && "short"]}>
  <h1>Filter dialog</h1>
  {#if query.has("form")}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        calls.submits += 1;
      }}
    >
      <label>Note <input name="note" /></label>
      {@render items()}
      <button>Save</button>
    </form>
  {:else}
    {@render items()}
  {/if}
</main>
