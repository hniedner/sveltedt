import type {
  DataTablePageInfo,
  DataTableQuery,
  DataTableQueryProps,
  DataTableSearchOption,
  DataTableStatus,
  PaginationQueryProps,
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
  readonly name?: string | undefined;
  /** The table column id the entry serves; absent: no table column sorts or filters by it. */
  readonly id?: string | undefined;
  /**
   * Sent to the server as given, `true` when not given, as in DataTables; the helper does not enforce it: a filter on
   * an entry with `searchable: false` is still sent.
   */
  readonly searchable?: boolean | undefined;
  /**
   * Sent to the server as given, `true` when not given, as in DataTables; the helper does not enforce it: a sort on an
   * entry with `orderable: false` is still sent.
   */
  readonly orderable?: boolean | undefined;
}

/** What the connection helper's query holds beyond `DataTableQuery`: the search settings. */
export interface ConnectionSearchSettings {
  /**
   * The search settings, by search option id: read only while `searchOptions` is given, and held then with every
   * option's id, an option given no entry, or a value that is no choice of it, at its first choice, and an entry that
   * names no option dropped (a stored query outlives an option or a choice removed later). Not a record, or an entry
   * that is not a text, is refused as a field that breaks its type is. Without `searchOptions` it is not held.
   */
  readonly searchSettings?: Readonly<Record<string, string>>;
}

/**
 * The query. The helper reads the whole query once, at creation, and then holds the live query: read it back, and
 * write a new one, through the returned object's `query`.
 *
 * @inline
 */
export type ConnectionQuery = DataTableQuery & ConnectionSearchSettings;

/**
 * The query the helper holds: every field of `DataTableQuery`, its defaults applied, and `searchSettings` while
 * `searchOptions` is given (every option's id with its value), absent otherwise.
 */
export type ConnectionHeldQuery = Required<DataTableQuery> &
  ConnectionSearchSettings;

/**
 * The request as the plain object of the JSON form (`form: "json"`) a DataTables 2.x or 3.x client builds, without its
 * `fixed` and `groups` keys; the other forms receive the same fields as a `URLSearchParams`.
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
  /**
   * The initial query, read once, at creation. One whose fields break its type is refused as a sort on a column id no
   * map entry serves is: the table is failed (from creation with `answer` given, else after mount) and sends nothing,
   * `onerror` is called once, at mount, and the returned `query` reads it as given (a value not to write back into
   * the page's address) until a valid query replaces it: one written, or one a sort, a search, a filter or "Reset table"
   * asks for that changes the fields refused ("Reset table" restores no sort when the initial sort breaks its type).
   */
  readonly query: ConnectionQuery;
  /**
   * The answer body your backend gave for `query`, loaded on the server (in a SvelteKit `load`, for example): the table
   * shows it from creation, so the server's HTML holds its rows, and no request goes out on mount (in
   * development one can, for the row after a short page; it counts in `draw`). Where it shows that the page asked for
   * lies past the last one, the table starts loading instead, and the mount asks for the last page. It is read with the
   * checks of every answer, except `draw`, and counts as draw 1, so the next request sends `draw=2`. Build the
   * server's request with `createConnectionRequest`. When it cannot be read, or the query names a column id no map
   * entry serves, the table starts failed and `onerror` is called once, at mount, so never on the server. `undefined`
   * is no answer: the helper then loads the first page on mount.
   *
   * What a SvelteKit `load` returns is written into the page's HTML: pass only `data`, `recordsTotal`,
   * `recordsFiltered` and whether there is an `error`, never the backend's error text, and rows holding only what
   * the page may show.
   */
  readonly answer?: unknown;
  /**
   * Called once for each failure: an answer's failure (an answer that cannot be mapped, its message naming the check
   * that failed, or a truthy `error`), a `send` failure passed as it is (a rejection or a thrown value; a missing
   * promise is a `TypeError` the helper provokes), and a refused sort, filter or search (a sort entry or a
   * filter names a column id that no map entry serves, or a value breaks its type): a refusal is a `QueryRefusal`, so `String(error)`
   * reads "QueryRefusal: ..." (`isQueryRefusal`). For a failure of a sent request, `table.busy` is false and
   * `table.status` is `'failed'` before the call; the same status holds for a refusal on the load path (which leaves
   * `busy` as it was, but where a request for another query runs: that is aborted, and `busy` is false); a refused `onsort`, `onfilters`, `onsearch`, `onsearchsettings`, `onreset`,
   * `pager.onpage` or `pager.onsize` leaves both as they were.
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
  /**
   * The search options the user chooses beside the search field (matching the words or the meaning, say), passed on
   * in `table`: declare one only where your server supports it, so the table shows no control the server cannot
   * answer. With it the query holds `searchSettings`, which `send` receives in `query`: add the value to the request
   * yourself (`if (query.searchSettings?.mode === "meaning") request.set("mode", "meaning")`; in the JSON form, whose
   * request is a plain object, `{ ...request, mode: "meaning" }`), as the helper writes nothing of it into the request. A server load does the same for `createConnectionRequest`'s request, adding only a
   * value that is one of the option's choices: a first page loaded under a given value that is none of them answers
   * another query, so the helper drops it and the mount loads the first page under the first choice. A change goes to the first page and keeps the order, as a new
   * search does; "Reset table" restores the initial settings (every option at its first choice when the initial
   * settings were refused), and `table.oncancel` with rows on screen restores those the rows were asked with.
   * Options that break their type (not a list; an option without a text id, words, or two choices or more, each
   * with a text value and words; an id or a value of one option given twice) are refused at mount through `onerror`,
   * and the helper then holds no settings.
   * Read once, at creation: options given later, through a getter filled after mount, are not seen.
   */
  readonly searchOptions?: readonly DataTableSearchOption[] | undefined;
}

/**
 * The options of the bracketed and the dotted form: `send` receives a `URLSearchParams`. Type a separately written
 * `send` by its member, not by `ConnectionOptions["send"]`. Stated limit: a `form` the types do not allow (plain
 * JavaScript) is sent bracketed.
 */
export interface ConnectionParamsOptions extends ConnectionBaseOptions {
  /**
   * The application's transport: it resolves with the parsed answer body, not a `Response`. The helper calls it with
   * one object holding the `request` and an abort `signal`, which is aborted when a later request is sent, or refused for a changed query, the request
   * is cancelled (`table.oncancel`) or the component unmounts while this one runs. A rejection, a synchronous throw or
   * a missing promise is a failure, passed to `onerror` as it is. In development it is called once more after a page
   * with two rows or more, but fewer than `recordsFiltered` says it holds, its `query` and `request` asking for the one
   * row after that page (`limit` 1); a failure of that call is not reported. So `send` only sends: what the page keeps
   * of the query, it reads from the connection.
   */
  readonly send: (context: {
    readonly request: URLSearchParams;
    readonly signal: AbortSignal;
    /** The query the request was built from, `searchSettings` included while `searchOptions` is given. */
    readonly query: ConnectionHeldQuery;
  }) => Promise<unknown>;
  /**
   * The form of the request: the bracketed one when not given; the dotted one keeps list indexes in brackets and joins
   * object keys with a dot.
   */
  readonly form?: "bracketed" | "dotted" | undefined;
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
    /** The query the request was built from, `searchSettings` included while `searchOptions` is given. */
    readonly query: ConnectionHeldQuery;
  }) => Promise<unknown>;
  /** The JSON form. */
  readonly form: "json";
}

/** The options of `createConnection`: one of the two forms' options. */
export type ConnectionOptions = ConnectionParamsOptions | ConnectionJsonOptions;

/**
 * What `createConnectionRequest` reads of its options: the column map and the form, as `createConnection` takes them,
 * so the helper's whole options object can be passed.
 */
export interface ConnectionRequestOptions {
  /** The column map: entry `i` describes the backend's column `i`. */
  readonly columns: readonly ConnectionColumn[];
  /** The form of the request: the bracketed one when not given. */
  readonly form?: "bracketed" | "dotted" | "json" | undefined;
}

/**
 * The type of the request `createConnectionRequest` returns for options of type `Options`: the plain object for a
 * `form` that is always `"json"`, a `URLSearchParams` for a `form` that never is (or none), and either when `form`
 * may be `"json"` or not (a `ConnectionOptions`, a `form` typed as a union, an optional `"json"`). A `form` the types
 * do not allow, such as `"jsn"`, is a compile error; a `form` widened to `string` needs `as const` or `satisfies`.
 */
export type ConnectionRequestFor<Options extends ConnectionRequestOptions> =
  "form" extends keyof Options
    ? [Options["form"]] extends ["json"]
      ? ConnectionRequest
      : "json" extends Options["form"]
        ? ConnectionRequest | URLSearchParams
        : URLSearchParams
    : URLSearchParams;

/**
 * What `createConnection` returns: the props of `DataTable` and, once an answer is mapped, of `Pagination`. `Row` is
 * the application's claim about the rows of its answers, which the helper passes on unread.
 */
export interface Connection<Row> {
  /**
   * The props of `DataTable` the helper holds: spread them onto the table first (`{...connection.table}`), then the
   * application's own (columns, caption and the rest).
   */
  readonly table: DataTableQueryProps<Row> & {
    /** Where the rows stand. */
    readonly status: DataTableStatus;
    /** Whether a newer answer is on its way while the rows shown stay. */
    readonly busy: boolean;
    /** Cancels the running request. */
    readonly oncancel: () => void;
    /** Sends the current query again; the same function as `reload`. */
    readonly onretry: () => void;
    /** `pager`'s four numbers, so the table's live count says the pager's line; `undefined` while `pager` is. */
    readonly pageInfo: DataTablePageInfo | undefined;
    /** The declared search options; `undefined` without `searchOptions` or when they were refused. */
    readonly searchOptions: readonly DataTableSearchOption[] | undefined;
    /** The held search settings; `undefined` while the helper holds none. */
    readonly searchSettings: Readonly<Record<string, string>> | undefined;
    /**
     * Takes the next search settings: read as a written query's are, then sent from the first row with the order
     * and the search kept; equal settings send nothing, and while the helper holds none it does nothing.
     */
    readonly onsearchsettings: (next: Readonly<Record<string, string>>) => void;
  };
  /** The props of `Pagination` once an answer is mapped; `undefined` before the first answer. */
  readonly pager: PaginationQueryProps | undefined;
  /** Sends the current query again, the page included; `table.onretry` is the same function. */
  readonly reload: () => void;
  /**
   * The current query, every field given, with the props' own values (`query.sort` is `table.sort`; `offset` and
   * `limit` are the pager's, and are given before the first answer too). The same object while the query is
   * unchanged. Read it from the returned object, never destructured: it is a getter. The helper holds copies of the
   * sort and filters it is given, so a list or object changed later in place reaches nothing.
   */
  get query(): ConnectionHeldQuery;
  /**
   * Writes a whole query: a field left out takes its default, not its current value, so change one field with
   * `connection.query = { ...connection.query, offset: 20 }`. Reading `query` afterwards gives the query held, with its
   * defaults filled. A query equal in value to the current one does nothing (`reload()` sends it again). A query whose
   * fields break its type (plain JavaScript, or text parsed from the address) is refused, naming the field: `onerror`
   * once, nothing changes, nothing is sent; so is a sort or filter on a column id no map entry serves, as
   * `table.onsort` refuses it. Otherwise the query becomes the one written and one request is sent for it, aborting a
   * running one; the offset is taken as given, until an answer shows that it lies past the last page: then the helper
   * asks once for the last page. "Reset table" still restores the sort of `options.query`, or none if
   * that sort breaks its type.
   *
   * A query read from the page's address is text anyone can put in a link: build it field by field from what you
   * parsed (sort ids of the table's sortable columns, each once, with their allowed directions; filters of the kinds
   * and options each column's filter has; a limit from your page sizes), never pass parsed JSON through. A query the
   * table cannot show makes it show its invalid-input alert, and your backend checks every request in any case.
   *
   * Before mount (in the component's script, or during a server render) a write only sets the query: the mount sends
   * it, or reports its refusal then, so a server render never calls `onerror`. A different query written then drops a
   * given `answer`, which no longer answers it: the table starts loading and the mount sends the query (an `answer`
   * that could not be read is still reported at mount). An intent then is a write of the query it gives, and `reload()`
   * and `table.onretry` send nothing. After unmount a write only sets the query, with no column id checked, and one
   * that breaks its type changes nothing; `reload()`, `table.onretry` and every intent send nothing and call no
   * `onerror`. A query known only in the browser (saved in `localStorage`) is written in an `$effect`, so the server's
   * HTML and the hydrated page agree, and that write, after the mount's own request, aborts it and sends the query
   * written. A write never makes an `$effect` depend on the helper's state; read `query` inside `untrack` when the
   * effect spreads it, or the effect runs again on each change the user makes.
   *
   * @param query The whole query to hold; a field left out takes its default.
   */
  set query(query: ConnectionQuery);
}
