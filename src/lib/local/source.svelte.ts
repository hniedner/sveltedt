import { DEV } from "esm-env";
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
  warnOfNull,
} from "../intents.js";
import type { HeldQuery, QueryIntent } from "../intents.ts";
import { answerer } from "./answers.js";
import type { Answered } from "./answers.ts";
import type { LocalColumns, LocalTableColumn } from "./query.ts";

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
  readonly tableColumns?: readonly LocalTableColumn<Row>[] | undefined;
  /**
   * How long one query may take, in milliseconds, as `createLocalQuery`'s: on a server 10,000 and 0.1 for each row by
   * default, in a browser no limit; read once, at creation. A query stopped by it is a failure as any other: `onerror`
   * gets it, and the table is `'failed'`.
   */
  readonly maxTime?: number | undefined;
  /** The initial query, read once, at creation, and then held. */
  readonly query: DataTableQuery;
  /**
   * Called once for each failure: a query the rows cannot answer (an unknown column id, a bad query or locale), new rows
   * that fail, a `rows` function that throws; and once for each list and column where a function of yours throws for a
   * row, or a row holds a value no sort orders. Such a row costs no more than itself: it stays in the answer, first, and
   * `table.isUnreadable` is true for it. Only where no row can be read is the query refused. Not given: the failure goes to
   * `console.error`. `table.status` is `'failed'` before the call when the failure leaves no page. A failure at
   * creation is reported before `createLocalSource` returns. Stated limit: it must not throw. Optional, unlike the
   * connection helper's: a failure here comes from the page's own rows, column map or query, which the console shows
   * during development, while the helper's come at run time from a network and a server. A page or a page
   * size the pager's numbers do not allow, and a written query that breaks its type, change nothing. A query refused
   * for what it says (its shape, an unknown column id, a text of more than 255 words) is a `QueryRefusal`
   * (`isQueryRefusal` of `@coding_doc/sveltedt/query`).
   */
  readonly onerror?: ((error: unknown) => void) | undefined;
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
    /** Whether the present filters, search or sort could not read a row: the table says so right under it. */
    readonly isUnreadable: (context: { readonly row: Row }) => boolean;
  };
  /**
   * The props of `Pagination` once a query is answered; `undefined` while the source has failed, at any time (the
   * connection helper's `pager` is `undefined` only before its first answer).
   */
  readonly pager: PaginationQueryProps | undefined;
  /**
   * The query held, every field given, with the props' own values (`query.sort` is `table.sort`; `offset` and `limit`
   * are the pager's). The same object while the query is unchanged. Read it from the returned object, never
   * destructured: it is a getter. A query that the rows cannot answer is held too, while `status` is `'failed'`, so
   * look at `status` before you write one into the page's address; an initial one that is no object reads as the empty
   * query. The source holds copies
   * of the sort and filters it is given, so a list or object changed later in place reaches nothing.
   */
  get query(): Required<DataTableQuery>;
  /**
   * Writes a whole query: a field left out takes its default, not its current value (`sort`, `search` and
   * `offset` given as null too), so change one field with
   * `source.query = { ...source.query, offset: 20 }`. It is answered at once: the rows, the pager and `status`
   * `'ready'`, also when it replaces a query that failed. The offset is taken as given, unless it is at or past the
   * total: then the page starts at the first page, as at creation (the connection helper sends it as given, as only its
   * server knows the total, and then asks for the last page). Until `rows` first gives a list with a row in it, the offset is held as given, and those
   * first rows place it. A query equal in value to the one held does nothing, also while it is failed, unless it
   * breaks its type. A query the rows cannot answer (a column id the map lacks, a function of yours that throws for every
   * row) is held, the table is `'failed'`, and `onerror` is called once with an `Error` that
   * names the column. One that breaks its type calls `onerror` with an `Error` that names the field, and changes
   * nothing. In the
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

// Whether a query is of its type: here a sort names each column at most once too, as the query function's own check
// has it
const fits = (query: HeldQuery): boolean =>
  !(misfit(query) instanceof Error) && isSortList(query.sort);

// One read of the application's rows: the list, or what reading it threw
type Read<Row> =
  { readonly list: readonly Row[] } | { readonly failure: unknown };
// Where the page starts once the answer's total is known
type Place = (offset: number, total: number, limit: number) => number;

// An initial offset at or past the total starts at the first page (DataTables' setStartPosition)
const firstIfPast: Place = (offset, total) => (offset < total ? offset : 0);
// New rows that leave the offset at or past the total show the last page
const lastIfPast: Place = (offset, total, limit) =>
  offset < total ? offset : Math.max(0, Math.ceil(total / limit) - 1) * limit;
const asAsked: Place = (offset) => offset;

// The column map, the table columns and the time limit as read at creation, or what reading them threw
type Taken =
  | {
      readonly columns: unknown;
      readonly copy: unknown;
      readonly maxTime: number | undefined;
    }
  | { readonly failure: unknown };

// The column map and the table columns read once, at creation: each map entry's fields (LOCAL-62) and each item's id
// and value (LOCAL-61), so a map, list or item changed later reaches no query function built for new rows. A map or
// list of the wrong shape is copied as it is, for the query function to refuse (LOCAL-60), a hole as undefined. A
// getter that throws here is a failure at creation, which every query function throws
function takeColumns<Row>(options: LocalSourceOptions<Row>): Taken {
  try {
    const map: unknown = options.columns;
    const given: unknown = options.tableColumns;
    return {
      // The fields createLocalQuery reads, as it copies them (query.ts loads without Svelte, LOCAL-07)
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
      maxTime: options.maxTime,
    };
  } catch (failure) {
    return { failure };
  }
}

function readRows<Row>(options: LocalSourceOptions<Row>): Read<Row> {
  try {
    return { list: options.rows() };
  } catch (failure) {
    return { failure };
  }
}

// The query function over a read, or one that throws why there is none, and what it could not read and nobody was told
type Ask<Row> = (q: DataTableQuery) => Answered<Row>;
interface Opened<Row> {
  readonly ask: Ask<Row>;
  readonly unread: Error[];
}
function open<Row>(got: Read<Row>, taken: Taken, locale: string): Opened<Row> {
  const unread: Error[] = [];
  try {
    if ("failure" in got) throw got.failure;
    if ("failure" in taken) throw taken.failure;
    const options = {
      rows: got.list,
      columns: taken.columns as LocalColumns<Row>,
      locale,
      tableColumns: taken.copy as LocalSourceOptions<Row>["tableColumns"],
      maxTime: taken.maxTime,
    };
    return { ask: answerer(options, (each) => unread.push(each)), unread };
  } catch (failure) {
    return {
      ask: () => {
        throw failure;
      },
      unread,
    };
  }
}

// A query held and its page; none while the source has failed
interface Answer<Row> {
  readonly held: HeldQuery;
  readonly page: Answered<Row> | undefined;
}
// The held query's answer over a new read, with what the source keeps of it, and why there is no page
interface Preview<Row> extends Answer<Row> {
  readonly rows: readonly Row[] | undefined;
  readonly run: Opened<Row>;
  readonly failures: readonly unknown[];
}

// The query's page over the rows `run` answers from, at the offset `place` gives
function answered<Row>(
  { ask }: Opened<Row>,
  held: HeldQuery,
  place: Place,
): { readonly held: HeldQuery; readonly page: Answered<Row> } {
  const page = ask(held);
  const offset = place(held.offset, page.total, held.limit);
  // Made false never moves the offset (LOCAL-39's tests kill it); made true copies a query whose offset stays, so
  // `query` would be a new object and an effect reading it would run again (LOCAL-52's new-list row kills it)
  if (offset === held.offset) return { held, page };
  const moved = { ...held, offset };
  return { held: moved, page: ask(moved) };
}

// What a source holds and does, one per createLocalSource. Built only while a component initialises (its effect needs
// that context). The returned object's getters read `held` and `page`
class LocalPages<Row> {
  // The query held and its page, replaced as a whole
  // Its first value is set by the constructor; declared here, as the mutation run's instrumented constructor may not
  // hold a rune
  #answer = $state.raw() as Answer<Row>;
  readonly #options: LocalSourceOptions<Row>;
  readonly #locale: string;
  readonly #taken: Taken;
  // What `rows` gives, read again when what it reads changes; `readRows` catches what it throws
  readonly #got = $derived.by(() => readRows(this.#options));
  // The answer over a read not taken yet, none when it brings no new list. Derived, so the table gets the new rows with
  // the change that brought them: written by the effect below, in the middle of Svelte's update, they were drawn after
  // the table's own effects, and focus in a row that moved was lost
  readonly #next = $derived.by(() => {
    const got = this.#got;
    const { held } = this.#answer;
    return untrack(() =>
      this.#isNew(got) ? this.#preview(got, held) : undefined,
    );
  });
  // Derived one by one, so what reads the query does not run again for a new page alone
  readonly #held = $derived(this.#now().held);
  readonly #page = $derived(this.#now().page);
  // The read last answered, the list it gave (undefined when reading it threw) and the query function over it
  #seen: Read<Row>;
  #rows: readonly Row[] | undefined;
  #run: Opened<Row>;
  // Whether a list with a row in it was answered yet. Until then the total says nothing about where a page starts, so
  // an initial or written offset is held as given, and the first rows answered place it (#1757)
  #loaded = false;
  // The sort a reset restores, a copy of its own so a change to the sort shown does not reach it (LOCAL-62): none when
  // the initial one breaks its type, so a reset can recover (LOCAL-35)
  readonly #initialSort: readonly DataTableSortEntry[];

  constructor(options: LocalSourceOptions<Row>) {
    const { locale, query } = options;
    this.#options = options;
    this.#locale = locale;
    this.#taken = takeColumns(options);
    this.#seen = untrack(() => this.#got);
    this.#rows = "list" in this.#seen ? this.#seen.list : undefined;
    this.#run = untrack(() => open(this.#seen, this.#taken, locale));
    // A query that is no object is held as the empty one, whose missing limit the first answer refuses (LOCAL-37)
    const first = hold(isObject(query) ? query : ({} as DataTableQuery));
    this.#answer = { held: first, page: undefined };
    this.#initialSort = isSortList(first.sort) ? copySort(first.sort) : [];
    untrack(() =>
      this.#settle(
        () => this.held,
        (rows) => this.#starting(rows),
      ),
    );
    // Its first run, at once, finds creation's read, unless an `onerror` at creation changed what `rows` reads
    $effect.pre(() => {
      void this.#got;
      untrack(() => this.#adopt());
    });
  }

  #now(): Answer<Row> {
    return this.#next ?? this.#answer;
  }

  // A server keeps the first value of a derived one, so a query written in the script after a read is read directly
  get held(): HeldQuery {
    return $effect.tracking() ? this.#held : this.#now().held;
  }

  get page(): Answered<Row> | undefined {
    return $effect.tracking() ? this.#page : this.#now().page;
  }

  // Untracked, so an `onerror` that reads or sets state never makes the reading of the rows depend on it
  #report(error: unknown): void {
    const options = this.#options;
    untrack(() =>
      options.onerror ? options.onerror(error) : console.error(error),
    );
  }

  // Each row that the answer could not read and keeps, once. The console gets the message alone: the cause may hold a value
  #reportUnread(): void {
    const { onerror } = this.#options;
    for (const failure of this.#run.unread.splice(0))
      if (onerror) this.#report(failure);
      else console.error(failure.message);
  }

  #hasRows(rows = this.#rows): boolean {
    return !!rows?.length;
  }

  #starting(rows = this.#rows): Place {
    return this.#loaded || this.#hasRows(rows) ? firstIfPast : asAsked;
  }

  // Whether an answered query is the one held in value; a defined page means the held query was answered, so it is of
  // its type and the compare cannot throw
  #answered(asked: HeldQuery): boolean {
    return this.page !== undefined && sameQuery(asked, this.held);
  }

  // Answers the query `ask` gives, at the offset `place` gives, and holds it, also where the rows cannot answer it: then
  // without a page, as rows of the query before would pass for its result (#1864). One that breaks its type is
  // reported and changes nothing. An answered query equal to the one held keeps both objects (LOCAL-52)
  #settle(
    ask: () => HeldQuery,
    placeOver: (rows: readonly Row[] | undefined) => Place,
  ): void {
    let asked: HeldQuery | undefined;
    try {
      const query = (asked = ask());
      // Untracked, so an intent called in an effect makes it depend on the intent's argument alone (LOCAL-56, #1755)
      untrack(() => {
        // A new list given in the same step whose page the held query has not: the query asked for may have one
        const next = this.#next;
        if (next)
          try {
            const answer = answered(next.run, query, placeOver(next.rows));
            this.#take({ ...next, ...answer });
            return;
          } catch {
            // Answered from the list before, as the new one's failure is reported when it is taken
          }
        const answer = answered(this.#run, query, placeOver(this.#rows));
        if (this.#answered(answer.held)) return;
        this.#answer = answer;
        this.#loaded ||= this.#hasRows();
      });
    } catch (failure) {
      // The held query asked again keeps its object, and its page where it has one
      const next = asked;
      untrack(() => {
        if (
          next &&
          fits(next) &&
          !(fits(this.held) && sameQuery(next, this.held))
        )
          this.#answer = { held: next, page: undefined };
      });
      this.#report(failure);
    }
    this.#reportUnread();
  }

  apply(intent: QueryIntent): void {
    untrack(() => this.#catchUp());
    this.#settle(
      () =>
        nextQuery(
          untrack(() => this.held),
          intent,
        ),
      // Past the end an intent goes to the last page; a query written goes to the first (`#starting`)
      (rows) => (this.#loaded || this.#hasRows(rows) ? lastIfPast : asAsked),
    );
  }

  // Restores the initial sort and clears the filters and the search; the page size is kept
  reset(): void {
    this.apply({ kind: "reset", sort: this.#initialSort });
  }

  // A page or size the pager's numbers do not allow is refused before the query changes, as by the connection helper
  // (LOCAL-36): the size rule would otherwise derive an offset from it and name that
  turn(intent: Extract<QueryIntent, { kind: "page" | "size" }>): void {
    const refused = pagerMisfit(intent);
    if (refused === undefined) this.apply(intent);
    else this.#report(refused);
  }

  // Whether a written query is the one held in value; a held query that breaks its type, an initial one refused, is the
  // same as no other, so a query written is answered over it (LOCAL-55)
  #unchanged(written: DataTableQuery): boolean {
    const next = misfit(written);
    return (
      !(next instanceof Error) && fits(this.held) && sameQuery(next, this.held)
    );
  }

  // The whole query written. Untracked, so a write in an effect never makes the effect depend on the source's state
  // (LOCAL-56). A query that is no object goes to the query function as given, which refuses it (LOCAL-54)
  replace(written: DataTableQuery): void {
    untrack(() => {
      this.#catchUp();
      if (this.#unchanged(written)) return;
      this.#settle(
        () => (isObject(written) ? hold(written) : (written as HeldQuery)),
        (rows) => this.#starting(rows),
      );
    });
  }

  // Takes a new list given in the same step before a change is answered: over the list before, an offset could lie past
  // the end, or a sort be refused for a row that has gone. One the held query has no page of waits: see `#settle`
  #catchUp(): void {
    if (this.#next?.page) this.#adopt();
  }

  // Whether a read brings a new list, or a failure to read one; the same list again is no new one
  #isNew(got: Read<Row>): boolean {
    return got !== this.#seen && !("list" in got && got.list === this.#rows);
  }

  // The held query answered over a new read
  #preview(got: Read<Row>, held: HeldQuery): Preview<Row> {
    const rows = "list" in got ? got.list : undefined;
    const run = open(got, this.#taken, this.#locale);
    const place = this.#loaded ? lastIfPast : this.#starting(rows);
    try {
      return { rows, run, failures: [], ...answered(run, held, place) };
    } catch (failure) {
      return { rows, run, failures: [failure], held, page: undefined };
    }
  }

  // Takes the answer over a new read, which the getters give already, and reports why there is none
  #adopt(): void {
    const next = this.#next;
    if (next === undefined) this.#seen = this.#got;
    else {
      this.#take(next);
      next.failures.forEach((failure) => this.#report(failure));
      this.#reportUnread();
    }
  }

  // Holds a new read, its query function and an answer over it
  #take({ rows, run, held, page }: Omit<Preview<Row>, "failures">): void {
    this.#seen = this.#got;
    this.#rows = rows;
    this.#run = run;
    this.#answer = { held, page };
    if (page) this.#loaded ||= this.#hasRows();
  }

  // Where the page shown stands: the pager's numbers, which the table's `pageInfo` gives too (LOCAL-57)
  position():
    | Pick<
        PaginationQueryProps,
        "offset" | "limit" | "total" | "unfilteredTotal"
      >
    | undefined {
    const { page } = this;
    return (
      page && {
        offset: this.held.offset,
        limit: this.held.limit,
        total: page.total,
        unfilteredTotal: page.unfilteredTotal,
      }
    );
  }
}

/**
 * Sorts, filters, searches and pages rows the application holds, for `DataTable` and `Pagination`: the same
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
  const pages = new LocalPages(options);
  return {
    table: {
      get rows() {
        return pages.page?.rows ?? [];
      },
      get status() {
        return pages.page ? "ready" : "failed";
      },
      busy: false,
      searchDelay: 0,
      get pageInfo() {
        return pages.position();
      },
      isUnreadable: ({ row }) => pages.page?.unread.has(row) ?? false,
      get sort() {
        return pages.held.sort;
      },
      get filters() {
        return pages.held.filters;
      },
      get search() {
        return pages.held.search;
      },
      // A sort or filters given as null or undefined, which only plain JavaScript passes, clear them, as the
      // connection helper's do (CONN-16, CONN-29)
      onsort: (sort: DataTableSortEntry[] | null | undefined) =>
        pages.apply({ kind: "sort", sort: sort ?? [] }),
      onfilters: (
        filters:
          Readonly<Record<string, DataTableFilterState>> | null | undefined,
      ) => {
        if (DEV) warnOfNull(filters);
        pages.apply({ kind: "filters", filters: filters ?? {} });
      },
      onsearch: (search: string) => pages.apply({ kind: "search", search }),
      onreset: () => pages.reset(),
    },
    get query(): HeldQuery {
      return pages.held;
    },
    set query(written: DataTableQuery) {
      pages.replace(written);
    },
    get pager() {
      const at = pages.position();
      return (
        at && {
          ...at,
          onpage: (offset: number) => pages.turn({ kind: "page", offset }),
          onsize: (limit: number) => pages.turn({ kind: "size", limit }),
        }
      );
    },
  };
}
