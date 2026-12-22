import { untrack } from "svelte";
import type {
  DataTableFilterState,
  DataTablePageInfo,
  DataTableQuery,
  DataTableQueryProps,
  DataTableSortEntry,
  PaginationQueryProps,
} from "../types.ts";
import { isObject, isSortList } from "../checks.js";
import {
  copySort,
  hold,
  misfit,
  nextQuery,
  pagerMisfit,
  sameQuery,
} from "../intents.js";
import type { HeldQuery, QueryIntent } from "../intents.ts";
import { createLocalQuery } from "./query.js";
import type { LocalColumns, LocalPage, LocalTableColumn } from "./query.ts";

/** The options of `createLocalSource`. */
export interface LocalSourceOptions<Row> {
  /**
   * Returns the row objects, in their given order: `() => data.rows`. Called once at creation and again whenever what
   * it reads changes; a new list is computed again, the same list is not. A list changed
   * in place is not seen: give a new list. The rows are kept as given, never made reactive. Rows that arrive later
   * (a fetch) start as an empty list, which the table shows as an empty, ready table: pass `DataTable` the `status`
   * `'loading'` until they arrive. It must only read: setting state in it throws Svelte's `state_unsafe_mutation`,
   * which the source reports as a failure to read the rows.
   */
  readonly rows: () => readonly Row[];
  /** The column map, as `createLocalQuery`'s; read once, at creation. */
  readonly columns: LocalColumns<Row>;
  /** The BCP 47 language tag whose collation orders text, as `createLocalQuery`'s; read once, at creation. */
  readonly locale: string;
  /**
   * The table's columns, so the search and a text filter match the text a cell shows, as `createLocalQuery`'s; read
   * once, at creation. A column's `value` must read only its row: one that reads other state is read again at the
   * next change of the filters or the search, or at once when `rows` reads that state too and returns a new list
   * (`() => data.rows.slice()`).
   */
  readonly tableColumns?: readonly LocalTableColumn<Row>[];
  /** The initial query, read once, at creation, and then held. */
  readonly query: DataTableQuery;
  /**
   * Called once for each failure: a query the rows cannot answer (an unknown column id, a value a sort cannot order,
   * a bad query or locale), new rows that fail, a `rows` function that throws. Not given: the failure goes to
   * `console.error`. `table.status` is `'failed'` before the call when the failure leaves no page. A failure at
   * creation is reported before `createLocalSource` returns. Stated limit: it must not throw. Optional, unlike the
   * connection helper's: a failure here comes from the page's own rows, column map or query, which the console shows
   * during development, while the helper's come at run time from a network and a server. A refused change shows
   * nothing on the table: give `onerror` when the page must tell the user. A query refused for what it says (its
   * shape, an unknown column id) is a `QueryRefusal` (`isQueryRefusal` of `@coding_doc/sveltedt/query`).
   */
  readonly onerror?: (error: unknown) => void;
}

/** What `createLocalSource` returns: the props of `DataTable` and, once a query is answered, of `Pagination`. */
export interface LocalSource<Row> {
  /** The props of `DataTable` the source holds: spread them onto the table first (`{...source.table}`). */
  readonly table: DataTableQueryProps<Row> & {
    /** `'ready'` while a page is answered, `'failed'` while none is: the source never loads, so never `'loading'`. */
    readonly status: "ready" | "failed";
    /** Never busy: each change is answered at once. */
    readonly busy: false;
    /** A search applies as the user types. */
    readonly searchDelay: 0;
    /** `pager`'s four numbers, so the table's live count says the pager's line; `undefined` while `pager` is. */
    readonly pageInfo: DataTablePageInfo | undefined;
  };
  /**
   * The props of `Pagination` once a query is answered; `undefined` while the source has failed, at any time (the
   * connection helper's `pager` is `undefined` only before its first answer).
   */
  readonly pager: PaginationQueryProps | undefined;
  /**
   * The query held, every field given, with the props' own values (`query.sort` is `table.sort`; `offset` and `limit`
   * are the pager's). The same object while the query is unchanged. Read it from the returned object, never
   * destructured: it is a getter. While an initial query that the rows cannot answer is held, it reads as given, or as
   * the empty query when it is no object (a value not to write back into the page's address). The source holds copies
   * of the sort and filters it is given, so a list or object changed later in place reaches nothing (LOCAL-62).
   */
  get query(): Required<DataTableQuery>;
  /**
   * Writes a whole query: a field left out takes its default, not its current value, so change one field with
   * `source.query = { ...source.query, offset: 20 }`. It is answered at once: the rows, the pager and `status`
   * `'ready'`, also when it replaces a query that failed. The offset is taken as given, unless it is at or past the
   * total: then the page starts at the first page, as at creation (the connection helper keeps it as given: only its
   * server knows the total). Until `rows` first gives a list with a row in it, the offset is held as given, and those
   * first rows place it. A query equal in value to the one held does nothing, also while it is failed, unless it
   * breaks its type. A query the rows cannot answer (one that breaks its type, a column id the map lacks, a value no
   * sort orders) calls `onerror` once with an `Error` that names the field or the column, and changes nothing. In the
   * component's script it is answered at once, as creation is, also during a server render. A write never makes an
   * `$effect` depend on the source's state; read `query` inside `untrack` when the effect spreads it, or the effect
   * runs again on each change the user makes.
   *
   * A query read from the page's address is text anyone can put in a link: build it field by field from what you
   * parsed (sort ids of the table's sortable columns, each once, with their allowed directions; filters of the kinds
   * and options each column's filter has; a limit from your page sizes), never pass parsed JSON through.
   *
   * @param query The whole query to hold; a field left out takes its default.
   */
  set query(query: DataTableQuery);
}

// One read of the application's rows: the list, or what reading it threw
type Read<Row> =
  { readonly list: readonly Row[] } | { readonly failure: unknown };
// Where the page starts once the answer's total is known
type Place = (offset: number, total: number, limit: number) => number;

// An initial offset at or past the total starts at the first page (DataTables' setStartPosition)
const atStart: Place = (offset, total) => (offset < total ? offset : 0);
// New rows that leave the offset at or past the total show the last page
const atLast: Place = (offset, total, limit) =>
  offset < total ? offset : Math.max(0, Math.ceil(total / limit) - 1) * limit;
const asAsked: Place = (offset) => offset;

/**
 * Sorts, filters, searches and pages rows the application holds, for `DataTable` and `Pagination` (PRD-B21): the same
 * table and pager props as the connection helper, without its transport, each change computed at once.
 *
 * Call it in a component's script: it reads `rows` again in an `$effect.pre`, which must be created while that
 * component initialises. On the server it computes the first page at creation, so the server-rendered page shows it.
 *
 * Read `pager` and `table`'s values from the returned object, never destructured: they are getters.
 */
export function createLocalSource<Row = unknown>(
  options: LocalSourceOptions<Row>,
): LocalSource<Row> {
  const { locale, query } = options;
  // The column map and the table columns read once, at creation: each map entry's fields (LOCAL-62) and each item's id
  // and value (LOCAL-61), so a map, list or item changed later reaches no query function built for new rows. A map or
  // list of the wrong shape is copied as it is, for the query function to refuse (LOCAL-60), a hole as undefined. A
  // getter that throws here is a failure at creation, which every query function throws
  const taken = (():
    | { readonly columns: unknown; readonly copy: unknown }
    | { readonly failure: unknown } => {
    try {
      const map: unknown = options.columns;
      const given: unknown = options.tableColumns;
      return {
        // The fields createLocalQuery reads, as it copies them (query.ts stays free of imports, LOCAL-07)
        columns: isObject(map)
          ? Object.fromEntries(
              Object.entries(map).map(([id, entry]) => [
                id,
                isObject(entry)
                  ? {
                      value: entry.value,
                      type: entry.type,
                      sortValue: entry.sortValue,
                      filterValue: entry.filterValue,
                      searchable: entry.searchable,
                    }
                  : entry,
              ]),
            )
          : map,
        copy: Array.isArray(given)
          ? Array.from(given as readonly unknown[], (item) =>
              isObject(item) ? { id: item.id, value: item.value } : item,
            )
          : given,
      };
    } catch (failure) {
      return { failure };
    }
  })();
  // Untracked, so an `onerror` that reads or sets state never makes the reading of the rows depend on it
  const report = (error: unknown): void =>
    untrack(() =>
      options.onerror ? options.onerror(error) : console.error(error),
    );
  const read = (): Read<Row> => {
    try {
      return { list: options.rows() };
    } catch (failure) {
      return { failure };
    }
  };
  // The query function over a read, or one that throws why there is none
  const open = (got: Read<Row>): ((q: DataTableQuery) => LocalPage<Row>) => {
    try {
      if ("failure" in got) throw got.failure;
      if ("failure" in taken) throw taken.failure;
      return createLocalQuery({
        rows: got.list,
        columns: taken.columns as LocalColumns<Row>,
        locale,
        tableColumns: taken.copy as LocalSourceOptions<Row>["tableColumns"],
      });
    } catch (failure) {
      return () => {
        throw failure;
      };
    }
  };
  // What `rows` gives, read again when what it reads changes; a derived value, so it never throws
  const got = $derived.by(read);
  // The read last answered, the list it gave (undefined when reading it threw) and the query function over it
  let seen = untrack(() => got);
  let rows = "list" in seen ? seen.list : undefined;
  let run = untrack(() => open(seen));
  // Whether a list with a row in it was read yet. Until then the total says nothing about where a page starts, so an
  // initial or written offset is held as given, and the first rows place it (#1757)
  let loaded = !!rows?.length;
  const starting = (): Place => (loaded ? atStart : asAsked);
  // The place of a new list: a start until one with rows was read
  function placeNew(): Place {
    if (loaded) return atLast;
    loaded = !!rows?.length;
    return starting();
  }
  // A query that is no object is held as the empty one, whose missing limit the first answer refuses (LOCAL-37)
  const first = hold(isObject(query) ? query : ({} as DataTableQuery));
  let held = $state.raw(first);
  // The answered page; none while the source has failed
  let page = $state.raw<LocalPage<Row>>();
  // The sort a reset restores, a copy of its own so a change to the sort shown does not reach it (LOCAL-62): none when
  // the initial one breaks its type, so a reset can recover (LOCAL-35)
  const initialSort = isSortList(first.sort) ? copySort(first.sort) : [];
  // Whether an answered query is the one held in value; a defined page means the held query was answered, so it is of
  // its type and the compare cannot throw
  const answered = (asked: HeldQuery): boolean =>
    page !== undefined && sameQuery(asked, held);
  // Answers the query `ask` gives, at the offset `place` gives, and holds it; a failure is reported and `fail` says
  // what it changes. With `keep`, an answered query equal to the one held keeps both objects (LOCAL-52)
  function settle(
    ask: () => HeldQuery,
    place: Place,
    fail: () => void,
    keep: boolean,
  ): void {
    try {
      let asked = ask();
      // Untracked, so an intent called in an effect makes it depend on the intent's argument alone (LOCAL-56, #1755)
      untrack(() => {
        let answer = run(asked);
        const offset = place(asked.offset, answer.total, asked.limit);
        // Made false never moves the offset (LOCAL-39's tests kill it); made true copies a query whose offset stays, so
        // `query` would be a new object and an effect reading it would run again (LOCAL-52's new-list row kills it)
        if (offset !== asked.offset)
          answer = run((asked = { ...asked, offset }));
        if (keep && answered(asked)) return;
        [held, page] = [asked, answer];
      });
    } catch (failure) {
      fail();
      report(failure);
    }
  }
  const failed = (): void => {
    page = undefined;
  };
  // Stryker disable next-line BooleanLiteral: `true` is equivalent, at creation no page is held, so `answered` is false
  untrack(() => settle(() => held, starting(), failed, false));
  // An intent's failure changes nothing
  const apply = (intent: QueryIntent): void =>
    settle(
      () =>
        nextQuery(
          untrack(() => held),
          intent,
        ),
      asAsked,
      () => {},
      true,
    );
  // A page or size the pager's numbers do not allow is refused before the query changes, as by the connection helper
  // (LOCAL-36): the size rule would otherwise derive an offset from it and name that
  function turn(intent: Extract<QueryIntent, { kind: "page" | "size" }>): void {
    const refused = pagerMisfit(intent);
    if (refused === undefined) apply(intent);
    else report(refused);
  }
  // Whether a written query is the one held in value; a held query that breaks its type (here a sort names each column
  // at most once, as the query function's own check has it), an initial one refused, is the same as no other, so a
  // query written is answered over it (LOCAL-55)
  const unchanged = (written: DataTableQuery): boolean => {
    const next = misfit(written);
    return (
      !(next instanceof Error) &&
      !(misfit(held) instanceof Error) &&
      isSortList(held.sort) &&
      sameQuery(next, held)
    );
  };
  // Answers a new read: a new list, or a failure to read one; the same list again changes nothing
  function adopt(next: Read<Row>): void {
    if (next === seen) return;
    seen = next;
    if ("list" in next && next.list === rows) return;
    rows = "list" in next ? next.list : undefined;
    run = open(next);
    settle(() => held, placeNew(), failed, false);
  }
  // Its first run, at once, finds creation's read, unless an `onerror` at creation changed what `rows` reads
  $effect.pre(() => {
    const next = got;
    untrack(() => adopt(next));
  });
  // Where the page shown stands: the pager's numbers, which the table's `pageInfo` gives too (LOCAL-57)
  const position = ():
    | Pick<
        PaginationQueryProps,
        "offset" | "limit" | "total" | "unfilteredTotal"
      >
    | undefined =>
    page && {
      offset: held.offset,
      limit: held.limit,
      total: page.total,
      unfilteredTotal: page.unfilteredTotal,
    };
  return {
    table: {
      get rows() {
        return page?.rows ?? [];
      },
      get status() {
        return page ? "ready" : "failed";
      },
      busy: false,
      searchDelay: 0,
      get pageInfo() {
        return position();
      },
      get sort() {
        return held.sort;
      },
      get filters() {
        return held.filters;
      },
      get search() {
        return held.search;
      },
      // A sort or filters given as null or undefined, which only plain JavaScript passes, clear them, as the
      // connection helper's do (CONN-16, CONN-29)
      onsort: (sort: DataTableSortEntry[] | null | undefined) =>
        apply({ kind: "sort", sort: sort ?? [] }),
      onfilters: (
        filters:
          Readonly<Record<string, DataTableFilterState>> | null | undefined,
      ) => apply({ kind: "filters", filters: filters ?? {} }),
      onsearch: (search: string) => apply({ kind: "search", search }),
      // Restores the initial sort and clears the filters and the search; the page size is kept
      onreset: () => apply({ kind: "reset", sort: initialSort }),
    },
    get query(): HeldQuery {
      return held;
    },
    // Untracked, so a write in an effect never makes the effect depend on the source's state (LOCAL-56). A query that
    // is no object goes to the query function as given, which refuses it (LOCAL-54)
    set query(written: DataTableQuery) {
      untrack(() => {
        if (unchanged(written)) return;
        settle(
          () => (isObject(written) ? hold(written) : (written as HeldQuery)),
          starting(),
          () => {},
          true,
        );
      });
    },
    get pager() {
      const at = position();
      return (
        at && {
          ...at,
          onpage: (offset: number) => turn({ kind: "page", offset }),
          onsize: (limit: number) => turn({ kind: "size", limit }),
        }
      );
    },
  };
}
