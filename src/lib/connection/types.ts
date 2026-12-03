import type {
  DataTableFilterState,
  DataTableProps,
  DataTableSortEntry,
  PaginationProps,
  SortDirection,
} from "../types.ts";

/**
 * One entry of the column map: entry `i` describes the backend's column `i`, so the order of the list is the
 * backend's order.
 */
export interface ConnectionColumn {
  /** The column's data source on the server, sent as `columns[i][data]`. */
  readonly data: string;
  /** The name the server knows the column by, never a free label; default `""`. */
  readonly name?: string;
  /** The table column id the entry serves; absent: no table column sorts or filters by it. */
  readonly id?: string;
  /**
   * Sent to the server as given, `true` when not given, as in DataTables; the helper does not enforce it: a filter on
   * an entry with `searchable: false` is still sent.
   */
  readonly searchable?: boolean;
  /**
   * Sent to the server as given, `true` when not given, as in DataTables; the helper does not enforce it: a sort on an
   * entry with `orderable: false` is still sent.
   */
  readonly orderable?: boolean;
}

/**
 * The query. The helper reads the whole query once, at creation, and then holds the live query: read it back from
 * `table.sort`, `table.filters`, `table.search` and `pager` (`pager` is `undefined` before the first answer).
 */
export interface ConnectionQuery {
  /** The order, the lead first; default none. */
  readonly sort?: readonly DataTableSortEntry[];
  /** The applied filter of each column, by table column id; default none. */
  readonly filters?: Readonly<Record<string, DataTableFilterState>>;
  /** The global search text, sent as given; default `""`. */
  readonly search?: string;
  /** Where the first page starts, a row index; default 0. */
  readonly offset?: number;
  /** The page size. */
  readonly limit: number;
}

/**
 * The request as the plain object of the JSON form (`form: "json"`) a DataTables 2.x client builds, without its
 * `fixed` lists; the other forms receive the same fields as a `URLSearchParams`.
 */
export interface ConnectionRequest {
  /** The request's number, counting from 1; an answer that gives `draw` must give this one. */
  readonly draw: number;
  /** The query's offset. */
  readonly start: number;
  /** The query's limit. */
  readonly length: number;
  /** The global search: its `value` the search text, its `regex` always false. */
  readonly search: {
    /** The search text. */
    readonly value: string;
    /** Always false: the text is never a regular expression. */
    readonly regex: boolean;
  };
  /**
   * One entry per column map entry, in its order: `data`, `name`, `searchable` and `orderable` as the map gives them
   * (`name` `""` and the booleans `true` when not given), and `search`, the column's filter: a text filter's text with
   * `regex` false, a categorical filter's selected values as the pattern `^(v1|v2)$` (each escaped) with `regex` true,
   * or `""` and false without a filter or with no option selected.
   */
  readonly columns: readonly {
    /** The map entry's `data`. */
    readonly data: string;
    /** The map entry's `name`, `""` when not given. */
    readonly name: string;
    /** The map entry's `searchable`, `true` when not given. */
    readonly searchable: boolean;
    /** The map entry's `orderable`, `true` when not given. */
    readonly orderable: boolean;
    /** The column's filter. */
    readonly search: {
      /** A text filter's text, a categorical filter's pattern, or `""` without a filter or a selected option. */
      readonly value: string;
      /** True for a categorical filter's pattern, else false. */
      readonly regex: boolean;
    };
  }[];
  /**
   * The order, the lead first: each entry's `column` the index of the map entry serving the sorted column id, `dir`
   * its direction and `name` that entry's `name`.
   */
  readonly order: readonly {
    /** The index of the map entry that serves the sorted column. */
    readonly column: number;
    /** The direction. */
    readonly dir: SortDirection;
    /** The map entry's `name`. */
    readonly name: string;
  }[];
}

interface ConnectionBaseOptions {
  /** The column map: entry `i` describes the backend's column `i`. */
  readonly columns: readonly ConnectionColumn[];
  /** The initial query, read once, at creation. */
  readonly query: ConnectionQuery;
  /**
   * Called once for each failure: an answer's failure (an answer that cannot be mapped, its message naming the check
   * that failed, or a truthy `error`), a `send` failure passed as it is (a rejection or a thrown value; a missing
   * promise is a `TypeError` the helper provokes), and a refused sort or filter (a sort entry or a filter names a
   * column id that no map entry serves). For a failure of a sent request, `table.busy` is false and `table.status` is
   * `'failed'` before the call; the same status holds for a refusal on the load path (which leaves `busy` as it was);
   * a refused `onsort` or `onfilter` leaves both as they were.
   *
   * An answer's failure carries `code`, a string or `null`; a rejection is your `send`'s own error: if your
   * transport's errors carry a string `code` (axios does), tell them apart in `send`.
   *
   * A rejection's value is passed as it is and may hold the request's headers: do not forward it to telemetry
   * unredacted. `code` is the server's string, untrusted text: never render it as HTML.
   *
   * Stated limits: `onerror` must not throw; a refused `reload()` while a request runs (reachable only by changing
   * the column map's entries meanwhile) sets `'failed'` and leaves `busy` and that request as they are, the request's
   * own end then applying; a `send` that throws synchronously, with an `onerror` that calls `reload()`, repeats
   * without end, and so does a refused sort or filter on the load path with an `onerror` that calls `reload()`: both
   * are synchronous recursion that ends in a stack overflow.
   */
  readonly onerror: (error: unknown) => void;
}

/**
 * The options of the bracketed and the dotted form: `send` receives a `URLSearchParams`. Type a separately written
 * `send` by its member, not by `ConnectionOptions["send"]`. Stated limit: a `form` the types do not allow (plain
 * JavaScript) is sent bracketed.
 */
export interface ConnectionParamsOptions extends ConnectionBaseOptions {
  /**
   * The application's transport: it resolves with the parsed answer body, not a `Response`. The helper calls it with
   * one object holding the `request` and an abort `signal`, which is aborted when a later request is sent, the request
   * is cancelled (`table.oncancel`) or the component unmounts while this one runs. A rejection, a synchronous throw or
   * a missing promise is a failure, passed to `onerror` as it is.
   */
  readonly send: (context: {
    readonly request: URLSearchParams;
    readonly signal: AbortSignal;
  }) => Promise<unknown>;
  /**
   * The form of the request: the bracketed one when not given; the dotted one keeps list indexes in brackets and joins
   * object keys with a dot.
   */
  readonly form?: "bracketed" | "dotted";
}

/** The options of the JSON form: `send` receives the plain object, which the application stringifies itself. */
export interface ConnectionJsonOptions extends ConnectionBaseOptions {
  /**
   * The application's transport, as in {@link ConnectionParamsOptions}, called with the `request` as a
   * {@link ConnectionRequest} and the abort `signal`.
   */
  readonly send: (context: {
    readonly request: ConnectionRequest;
    readonly signal: AbortSignal;
  }) => Promise<unknown>;
  /** The JSON form. */
  readonly form: "json";
}

/** The options of `createConnection`: one of the two forms' options. */
export type ConnectionOptions = ConnectionParamsOptions | ConnectionJsonOptions;

/**
 * What `createConnection` returns: the props of `DataTable` and, once an answer is mapped, of `Pagination`. `Row` is
 * the application's claim about the rows of its answers, which the helper passes on unread.
 */
export interface Connection<Row> {
  /**
   * The props of `DataTable` the helper holds: pass each to the table's prop of the same name, beside the
   * application's own (columns, caption and the rest).
   */
  readonly table: Readonly<
    Required<
      Pick<
        DataTableProps<Row>,
        | "rows"
        | "status"
        | "busy"
        | "onfilter"
        | "onclearfilter"
        | "onclearfilters"
        | "onsearch"
        | "onreset"
        | "oncancel"
        | "onretry"
      >
    >
  > & {
    // Written out, not picked: the prop's `null` is not a value the helper produces
    /** The applied order, the lead first. */
    readonly sort: readonly DataTableSortEntry[];
    /** Sends the next order. */
    readonly onsort: NonNullable<DataTableProps<Row>["onsort"]>;
    /** The applied filters, by column id. */
    readonly filters: Readonly<Record<string, DataTableFilterState>>;
    /** The applied global search text. */
    readonly search: string;
  };
  /** The props of `Pagination` once an answer is mapped; `undefined` before the first answer. */
  readonly pager:
    | Readonly<
        Required<
          Pick<
            PaginationProps,
            | "offset"
            | "limit"
            | "total"
            | "unfilteredTotal"
            | "onpage"
            | "onsize"
          >
        >
      >
    | undefined;
  /** Sends the current query again, the page included; `table.onretry` is the same function. */
  readonly reload: () => void;
}
