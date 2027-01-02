import { render } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { mount as connect } from "../../test/connection-harness.ts";
import { useConsoleErrors } from "../../test/console-spy.ts";
import { createConnectionRequest } from "./connection/index.ts";
import type { ConnectionColumn } from "./connection/index.ts";
import DataTable from "./DataTable.svelte";
import { createLocalQuery } from "./local/query.ts";
import type {
  LocalColumn,
  LocalQueryOptions,
  LocalTableColumn,
} from "./local/query.ts";
import {
  defaultMessages,
  defaultPageSizeMessages,
  defaultPagerMessages,
} from "./messages.js";
import PageSize from "./PageSize.svelte";
import Pagination from "./Pagination.svelte";
import type {
  DataTableColumn,
  DataTableProps,
  DataTableSelection,
  PageSizeProps,
  PaginationProps,
} from "./types.ts";

// The public types take an explicit `undefined` for each optional field an application passes in (#1763): it reads as
// the field left out. Every list below names all optional fields of its type, so a field added later must join it

interface Item {
  id: string;
  name: string;
}
type OptionalKeys<T> = {
  [K in keyof T]-?: object extends Pick<T, K> ? K : never;
}[keyof T];
type Undefineds<T> = Record<OptionalKeys<T>, undefined>;

const errors = useConsoleErrors({ faultsOnly: true });

const TABLE: Undefineds<DataTableProps<Item>> = {
  status: undefined,
  busy: undefined,
  pageInfo: undefined,
  messages: undefined,
  sort: undefined,
  onsort: undefined,
  multiSort: undefined,
  oncancel: undefined,
  onretry: undefined,
  filters: undefined,
  onfilters: undefined,
  onreset: undefined,
  criteria: undefined,
  onsearch: undefined,
  search: undefined,
  searchDelay: undefined,
  searchOnEnter: undefined,
  searchOptions: undefined,
  searchSettings: undefined,
  onsearchsettings: undefined,
  maxLength: undefined,
  heading: undefined,
  actions: undefined,
  panels: undefined,
  isUnreadable: undefined,
  rowClass: undefined,
  cellClass: undefined,
  striped: undefined,
  hover: undefined,
  cellBorders: undefined,
  orderColumn: undefined,
  stickyHeader: undefined,
  stickyTop: undefined,
  density: undefined,
  columnState: undefined,
  oncolumnstate: undefined,
  selection: undefined,
  onselectrow: undefined,
  onselectpage: undefined,
  onpointrow: undefined,
  pointedRow: undefined,
  detail: undefined,
  detailName: undefined,
  expanded: undefined,
  onexpand: undefined,
};
const COLUMN = {
  sortable: undefined,
  filter: undefined,
  class: undefined,
  headerClass: undefined,
  align: undefined,
  rowHeader: undefined,
  sticky: undefined,
  footer: undefined,
  cell: undefined,
} satisfies Undefineds<
  Extract<DataTableColumn<Item>, { value: (...args: never) => string }>
>;
const PAGER: Undefineds<PaginationProps> = {
  sizes: undefined,
  onsize: undefined,
  unfilteredTotal: undefined,
  emptyPage: undefined,
  messages: undefined,
};
const CONNECTION_COLUMN: Undefineds<ConnectionColumn> = {
  name: undefined,
  id: undefined,
  searchable: undefined,
  orderable: undefined,
};
const LOCAL_COLUMN: Undefineds<LocalColumn<Item>> = {
  value: undefined,
  type: undefined,
  sortValue: undefined,
  filterValue: undefined,
  searchable: undefined,
};
const LOCAL_TABLE_COLUMN: Undefineds<LocalTableColumn<Item>> = {
  value: undefined,
};
const LOCAL: Undefineds<LocalQueryOptions<Item>> = {
  tableColumns: undefined,
  maxTime: undefined,
};

// Every message of the given defaults, undefined
const none = (defaults: object): Record<string, undefined> =>
  Object.fromEntries(Object.keys(defaults).map((key) => [key, undefined]));

const rows: Item[] = [
  { id: "r1", name: "Beta" },
  { id: "r2", name: "Alpha" },
];
const name = {
  id: "name",
  label: "Name",
  value: ({ row }: { readonly row: Item }) => row.name,
};
const table: DataTableProps<Item> = {
  rows,
  columns: [name],
  getRowId: ({ row }) => row.id,
  caption: "Items",
  regionLabel: "Items",
};
const textColumn: DataTableColumn<Item> = {
  ...name,
  sortable: ["asc", "desc"],
  filter: { kind: "text" },
};
const kindColumn = {
  id: "kind",
  label: "Kind",
  value: () => "",
  filter: { kind: "categorical", options: [{ value: "a", label: "A" }] },
} as const;
const selection: DataTableSelection<Item> = {
  isSelected: () => false,
  name: ({ row }) => row.name,
};
// The features that need no snippet on, each with only what it needs, so what they read besides is left out or
// undefined
const featured: DataTableProps<Item> = {
  ...table,
  columns: [textColumn, kindColumn],
  onsort: () => {},
  onfilters: () => {},
  onsearch: () => {},
  onreset: () => {},
  oncolumnstate: () => {},
  selection,
  onselectrow: () => {},
  onselectpage: () => {},
};

// What a mount draws, without the ids Svelte counts up from mount to mount; a fault would make two alerts equal
function drawn(mount: () => { container: HTMLElement; unmount: () => void }) {
  const { container, unmount } = mount();
  // Without Svelte's own comments: the cells of a column with a `cell`, undefined too, hold one more
  const html = container.innerHTML
    .replaceAll("<!---->", "")
    .replace(/\bc\d+\b/g, "uid");
  expect(container.querySelector("[role=alert]")).toBeNull();
  expect(errors()).toEqual([]);
  unmount();
  return html;
}
const drawnTable = (props: DataTableProps<Item>) =>
  drawn(() => render(DataTable<Item>, props));
const drawnPager = (props: PaginationProps) =>
  drawn(() => render(Pagination, props));
const drawnSize = (props: PageSizeProps) =>
  drawn(() => render(PageSize, props));

describe("an optional field given as undefined reads as left out (#1763)", () => {
  it.each([
    ["with its features off", table],
    ["with its features on", featured],
  ])("in the table, %s", (_, props) => {
    const plain = drawnTable(props);
    expect(plain).toContain("Beta");
    expect(drawnTable({ ...TABLE, ...props })).toBe(plain);
    expect(
      drawnTable({
        ...props,
        columns: props.columns.map((column): DataTableColumn<Item> => ({
          ...COLUMN,
          ...column,
        })),
      }),
    ).toBe(plain);
    expect(drawnTable({ ...props, messages: none(defaultMessages) })).toBe(
      plain,
    );
  });

  it("in a selection and a categorical filter", () => {
    expect(
      drawnTable({
        ...featured,
        columns: [
          textColumn,
          {
            ...kindColumn,
            filter: { ...kindColumn.filter, emptyOption: undefined },
          },
        ],
        selection: { ...selection, isSelectable: undefined },
      }),
    ).toBe(drawnTable(featured));
  });

  it("in the pager and the page-size select", () => {
    const pager = {
      offset: 0,
      limit: 10,
      total: 25,
      label: "Pages",
      onpage: () => {},
    };
    const plain = drawnPager(pager);
    expect(plain).toContain("Showing 1 to 10 of 25");
    expect(drawnPager({ ...pager, ...PAGER })).toBe(plain);
    expect(drawnPager({ ...pager, messages: none(defaultPagerMessages) })).toBe(
      plain,
    );
    const size = { limit: 10, sizes: [10, 25], onsize: () => {} };
    const select = drawnSize(size);
    expect(select).toContain("<select");
    expect(drawnSize({ ...size, messages: undefined })).toBe(select);
    expect(
      drawnSize({ ...size, messages: none(defaultPageSizeMessages) }),
    ).toBe(select);
  });

  it("in the connection helper's options and column map", () => {
    // The request sent on mount and the settings held, for the given map and options
    const asked = (columns: ConnectionColumn[], over: object = {}) => {
      const { send, onerror, connection } = connect({
        columns,
        query: { limit: 10 },
        ...over,
      });
      expect(onerror).not.toHaveBeenCalled();
      expect(send).toHaveBeenCalledTimes(1);
      expect(connection.table.searchOptions).toBeUndefined();
      return send.mock.calls[0]?.[0].request.toString();
    };
    const plain = asked([{ data: "name" }]);
    expect(plain).toContain("draw=1");
    expect(
      asked([{ data: "name", ...CONNECTION_COLUMN }], {
        form: undefined,
        answer: undefined,
        searchOptions: undefined,
      }),
    ).toBe(plain);
    expect(
      createConnectionRequest(
        { columns: [{ data: "name", ...CONNECTION_COLUMN }], form: undefined },
        { limit: 10 },
      ).toString(),
    ).toBe(plain);
  });

  it("in the local query's options, column map and table columns", () => {
    const query = {
      sort: [{ id: "name", direction: "asc" }],
      search: "a",
      limit: 10,
    } as const;
    const options = { rows, columns: { name: {} }, locale: "en" };
    const undefineds = { ...options, columns: { name: LOCAL_COLUMN } };
    const plain = createLocalQuery(options)(query);
    expect(plain.rows.map((row) => row.id)).toEqual(["r2", "r1"]);
    expect(createLocalQuery({ ...undefineds, ...LOCAL })(query)).toEqual(plain);
    expect(
      createLocalQuery({
        ...undefineds,
        tableColumns: [{ id: "name", ...LOCAL_TABLE_COLUMN }],
      })(query),
    ).toEqual(plain);
  });
});
