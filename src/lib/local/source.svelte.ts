import type {
  DataTableProps,
  DataTableQuery,
  DataTableQueryProps,
  PaginationQueryProps,
} from "../types.ts";
import type { LocalColumns } from "./query.ts";

/** The options of `createLocalSource`. */
export interface LocalSourceOptions<Row> {
  /**
   * Returns the row objects, in their given order: `() => data.rows`. Called once at creation and again, before the
   * page updates, whenever what it reads changes; a new list is computed again, the same list is not. A list changed
   * in place is not seen: give a new list. The rows are kept as given, never made reactive.
   */
  readonly rows: () => readonly Row[];
  /** The column map, as `createQuery`'s; read once, at creation. */
  readonly columns: LocalColumns<Row>;
  /** The BCP 47 language tag whose collation orders text, as `createQuery`'s; read once, at creation. */
  readonly locale: string;
  /** The initial query, read once, at creation, and then held. */
  readonly query: DataTableQuery;
  /**
   * Called once for each failure: a query the rows cannot answer (an unknown column id, a value a sort cannot order,
   * a bad query or locale), new rows that fail, a `rows` function that throws. Not given: the failure goes to
   * `console.error`. Stated limit: it must not throw.
   */
  readonly onerror?: (error: unknown) => void;
}

/** What `createLocalSource` returns: the props of `DataTable` and, once a query is answered, of `Pagination`. */
export interface LocalSource<Row> {
  /** The props of `DataTable` the source holds: pass each to the table's prop of the same name. */
  readonly table: DataTableQueryProps<Row> &
    Readonly<
      Required<Pick<DataTableProps<Row>, "status" | "busy" | "searchDelay">>
    >;
  /** The props of `Pagination` once a query is answered; `undefined` while the source has failed. */
  readonly pager: PaginationQueryProps | undefined;
}

/** Not built yet: the statements of spec/local.md section 7 come with the next commits. */
export function createLocalSource<Row = unknown>(
  options: LocalSourceOptions<Row>,
): LocalSource<Row> {
  void options;
  const none = (): void => {};
  return {
    table: {
      rows: [],
      status: "failed",
      busy: false,
      searchDelay: 0,
      sort: [],
      filters: {},
      search: "",
      onsort: none,
      onfilter: none,
      onclearfilter: none,
      onclearfilters: none,
      onsearch: none,
      onreset: none,
    },
    pager: undefined,
  };
}
