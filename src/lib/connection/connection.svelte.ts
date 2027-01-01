import { DEV } from "esm-env";
import { onMount, untrack } from "svelte";
import type {
  DataTableFilterState,
  DataTableQuery,
  DataTableSortEntry,
  DataTableStatus,
  PaginationQueryProps,
} from "../types.ts";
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
import { isObject, isSortList } from "../checks.js";
import {
  isLeftOut,
  leftOutWarning,
  lowTotalWarning,
  readAnswer,
  surplusWarning,
} from "./answer.js";
import type { Answer } from "./answer.ts";
import { buildRequest, refusal, refusalOf, toParams } from "./request.js";
import { initialSearch, readSettings, sameSettings } from "./settings.js";
import type { InitialSearch, SearchSettings } from "./settings.ts";
import type {
  Connection,
  ConnectionHeldQuery,
  ConnectionOptions,
  ConnectionQuery,
  ConnectionRequest,
} from "./types.js";

// The initial query held: a query that is not an object (a list included) is held as the empty one, so nothing throws
// at creation, with the refusal createConnectionRequest and a written query give it (CONN-54)
function holdInitial(initial: unknown): {
  first: HeldQuery;
  notObject: Error | undefined;
} {
  const refused = isObject(initial) ? undefined : misfit(initial);
  return {
    first: hold((refused === undefined ? initial : {}) as DataTableQuery),
    notObject: refused instanceof Error ? refused : undefined,
  };
}

// The initial query held with its search settings read under the declared options (#1736), whether it is no object
// (CONN-54), and whether a given first page still answers it
function holdStart(options: ConnectionOptions) {
  const { first: fields, notObject } = holdInitial(options.query);
  const search = initialSearch(
    options.searchOptions,
    notObject ? undefined : options.query.searchSettings,
  );
  const first: ConnectionHeldQuery =
    search.settings === undefined
      ? fields
      : { ...fields, searchSettings: search.settings };
  return {
    first,
    notObject,
    search,
    // A given first page answers the initial query unless reading changed one of its settings (#1736)
    given: options.answer !== undefined && !search.changed,
  };
}

// The query for the last page, where an answer shows that the page asked for lies past it: a page pressed in the pager of
// the last answer while a search loads, rows removed meanwhile, or an old address. Shown, that answer would be a page
// without rows. A server with rows it cannot page to answers an offset within its total, which stays
function lastPage(
  { rows, total }: Answer<unknown>,
  asked: ConnectionHeldQuery,
): ConnectionHeldQuery | undefined {
  const { offset, limit } = asked;
  if (rows.length > 0 || total === 0 || offset < total) return undefined;
  return { ...asked, offset: Math.floor((total - 1) / limit) * limit };
}

// Where the row after a short page would be: a page with two rows or more, but fewer than the total says it holds. A server
// that caps the length by itself answers so, and its reader would never see the rest; so does one whose total is an
// estimate, or a row deleted between its count and its read, and there no row is missing. No rows at all are not
// asked about, as past a search engine's window: the table says that in words of its own. Nor is a single row, as
// nothing would tell the row found from it
function afterShort(
  { rows, total }: Answer<unknown>,
  { offset, limit }: ConnectionHeldQuery,
): number | undefined {
  const count = rows.length;
  return count > 1 && count < Math.min(limit, total - offset)
    ? offset + count
    : undefined;
}

// The mistake of the server that an answer shows by itself: more rows than asked for, or else a filtered total that ends
// before the rows received. A page past it without rows is one to leave, no wrong count
function mistakeIn(
  { rows: { length }, total }: Answer<unknown>,
  { offset, limit }: ConnectionHeldQuery,
): string | undefined {
  if (length > limit) return surplusWarning(limit, length, offset);
  return length > 0 && offset + length > total
    ? lowTotalWarning(total, length, offset)
    : undefined;
}

// What a connection holds and does, one per createConnection. The query, the answer and the state of the load are read
// by the returned object's getters, so they are state; the methods the table and the pager get are fields, so each can
// be called on its own
class ServerPages<Row> {
  // The last answer mapped, with the query its request was sent with; none before the first
  answer = $state.raw<Answer<Row> & { asked: ConnectionHeldQuery }>();
  status = $state<DataTableStatus>("loading");
  // True while a request runs with an answer on screen to keep
  busy = $state(false);
  // The current query, one object replaced as a whole, so a read gets the same object until it changes (CONN-46). Not
  // a `$derived` over five fields: on the server a derived created during the render is computed once, so a write in
  // the script would not reach it, and after unmount a derived is no longer recomputed
  // Its first value is set by the constructor; declared here, as the mutation run's instrumented constructor may not
  // hold a rune
  query = $state.raw() as ConnectionHeldQuery;
  // The declared search options, none when not given or refused (#1736)
  readonly declared: InitialSearch["declared"];
  readonly #options: ConnectionOptions;
  // The query held at creation, and the refusal of an initial value that is no object (CONN-54)
  readonly #first: ConnectionHeldQuery;
  readonly #notObject: Error | undefined;
  readonly #search: InitialSearch;
  // The sort of the query, which a reset restores (CONN-14), a copy of its own so a change to the sort shown does not
  // reach it (CONN-57); none when it breaks its type, so a reset can recover from an initial query refused by CONN-54
  readonly #initialSort: readonly DataTableSortEntry[];
  // Whether a first page was given and still answers the query: the mount below follows what creation did, unless a
  // different query written before it dropped the page (CONN-52)
  #given: boolean;
  // The draw of the last request sent, 0 before the first; a given answer counts as draw 1 (CONN-40)
  #draw: number;
  // The controller of the request now running; none once it settled. And the query the last request asks for
  #controller: AbortController | undefined;
  #asked: ConnectionHeldQuery | undefined;
  // The controller of the last question about the row after a short page, and whether a row it found was named
  #question: AbortController | undefined;
  #warned = false;
  // Requests are sent only while mounted: before mount (in the script, or during a server render) the mount sends the
  // query, and after unmount nothing is left to show an answer (CONN-51)
  #mounted = false;
  // The failures reported at mount, never on the server, in this order: declared search options that break their type,
  // as the helper then holds no settings (#1736), a given answer that cannot be read (CONN-41), then each write refused
  // before mount (CONN-53); a refused initial query follows them. First of all comes a page found unreadable under a
  // refused query that a write replaced (`#unreadable`)
  readonly #unreported: Error[];
  // A given page that could not be read under a refused query, reported only if a write replaces that query
  #unreadable: Error | undefined;

  constructor(options: ConnectionOptions) {
    const { first, notObject, search, given } = holdStart(options);
    this.#options = options;
    this.query = first;
    this.declared = search.declared;
    this.#first = first;
    this.#notObject = notObject;
    this.#search = search;
    this.#initialSort = isSortList(first.sort) ? copySort(first.sort) : [];
    this.#given = given;
    this.#draw = given ? 1 : 0;
    this.#unreported = [...search.refusedOptions];
    if (given) this.#showGiven();
  }

  // Shows a given answer from creation, or the failed state when it cannot be read or its query cannot be sent
  #showGiven(): void {
    const asked = this.query;
    const refused = this.#refusalNow();
    // Read whether or not the query is refused: a page that cannot be read is the server load's fault. Under a refused
    // query the mount reports the refusal alone (CONN-41: once), unless a write replaces that query, which reports the
    // page instead (CONN-52)
    const read = readAnswer<Row>(this.#options.answer, undefined);
    if (read instanceof Error) {
      if (refused === undefined) this.#unreported.push(read);
      else this.#unreadable = read;
    }
    if (refused !== undefined || read instanceof Error) this.status = "failed";
    else this.#showOrAsk(read, asked);
  }

  // Shows the given page, or where it lies past the last one starts as without it, at the last page
  #showOrAsk(read: Answer<Row>, asked: ConnectionHeldQuery): void {
    const last = lastPage(read, asked);
    if (last !== undefined) {
      this.query = last;
      this.#given = false;
    } else {
      this.answer = { ...read, asked };
      this.status = "ready";
    }
  }

  // The mount: reports what was held back, then sends the query, or reports the refusal of the one a given answer
  // cannot answer unless a write replaced that query (CONN-41). Returns the unmount
  mount(): () => void {
    const onerror = (error: Error): void => this.#options.onerror(error);
    this.#mounted = true;
    this.#write = this.#writeWhileMounted;
    this.#refuse = onerror;
    const before = this.#draw;
    for (const error of this.#unreported) onerror(error);
    if (this.#given) this.#followGiven();
    // Not again for a query that `onerror` wrote, which was sent as it was written
    else if (this.#draw === before) this.load();
    return () => {
      // After unmount a write only sets the query, and a refused one changes nothing
      this.#write = this.#set;
      this.#refuse = () => {};
      this.#mounted = false;
      this.#controller?.abort();
      this.#question?.abort();
    };
  }

  // The mount with a given answer
  #followGiven(): void {
    const refused = this.#refusalNow();
    if (refused !== undefined) this.#options.onerror(refused);
    else if (this.answer !== undefined) this.#askAfter(this.answer);
  }

  // The refusal of the query held now: the initial value's own while it stands, so a query that is no object is
  // named as such (CONN-54), and so are initial settings that break their type
  #refusalNow(): Error | undefined {
    const { query } = this;
    const refused = () => refusalOf(this.#options.columns, query);
    return query === this.#first
      ? (this.#notObject ?? refused() ?? this.#search.refused)
      : refused();
  }

  // Sends the query while mounted. Untracked, as every intent below is from the point where it has read its own
  // argument: an effect that calls one follows the application's state, never the helper's, whose change by the answer
  // would run it again (CONN-50, #1755)
  readonly load = (): void =>
    untrack(() => {
      const running = this.#controller;
      this.#question?.abort();
      // Unless a listener of that signal started a load, which sends the query held now
      if (this.#mounted && this.#controller === running) this.#loadNow();
    });

  // `isLastPage`: the request for the last page, in place of one past it
  #loadNow(isLastPage = false): void {
    const refused = this.#refusalNow();
    if (refused !== undefined) return this.#notSent(refused);
    const signal = this.#supersede();
    // A listener started another load, which took this one's place, or unmounted the component
    if (signal.aborted) return;
    if (this.status === "ready") this.busy = true;
    else {
      // Not busy, even when a load refused while a busy request ran left it set (CONN-23): every intent and write is
      // refused before the query changes, so that takes a column map changed in place (onerror's stated limit)
      this.status = "loading";
      this.busy = false;
    }
    this.#request(++this.#draw, signal, isLastPage);
  }

  // Puts a new load in the place of the running request, before that one's listeners hear the abort; returns its signal
  #supersede(): AbortSignal {
    const running = this.#controller;
    const replacement = new AbortController();
    this.#controller = replacement;
    running?.abort();
    // Not the field's: a listener may have put a newer load there and aborted this one
    return replacement.signal;
  }

  // A refused query is not sent. A request that runs for another one is dropped: its rows would stand under this one's page
  #notSent(refused: Error): void {
    this.status = "failed";
    const drop = this.#asked !== this.query && this.#detach();
    try {
      this.#options.onerror(refused);
    } finally {
      // Last: a listener of the signal may repair the query and load it
      if (drop) drop();
    }
  }

  // Sends the query held as request number `sent` and shows its answer
  #request(sent: number, signal: AbortSignal, isLastPage: boolean): void {
    const asked = (this.#asked = this.query);
    const request = buildRequest(this.#options.columns, asked, sent);
    // A request that fails for any reason ends the same way: not busy, `'failed'`, then one call of `onerror`. The
    // outcome of a request whose signal was aborted (superseded, or running at unmount) is dropped.
    const fail = (reason: unknown): void => {
      if (signal.aborted) return;
      this.#controller = undefined;
      this.busy = false;
      this.status = "failed";
      this.#options.onerror(reason);
    };
    try {
      void this.#send(request, signal, asked).then((body) => {
        const read = readAnswer<Row>(body, sent);
        // Asked after the reading, as a getter of the answer can start another load
        if (signal.aborted) return;
        if (read instanceof Error) return fail(read);
        this.#controller = undefined;
        // Once: a last page that is empty too is shown as it is
        if (!isLastPage && this.#toLastPage(read, asked)) return;
        this.busy = false;
        this.answer = { ...read, asked };
        this.status = "ready";
        this.#askAfter(this.answer);
      }, fail);
    } catch (thrown) {
      fail(thrown);
    }
  }

  // In development, names in the console more rows than asked for, or a total below them; else asks quietly for the
  // one row after a short page, and names a row there that the page does not show. One line for each table. The page
  // stays: a row there is a sign that the server caps the length, no proof, as a sort with equal values can order
  // two requests differently, and rows can go between them. So a reader is told nothing, and in production no
  // request is sent. A later load and the unmount drop the question
  #askAfter(shown: Answer<Row> & { asked: ConnectionHeldQuery }): void {
    // Not beside a load, which `onerror` may have started at mount. A failure of the request says nothing about the row
    if (!DEV || this.#warned || this.#controller) return;
    const mistake = mistakeIn(shown, shown.asked);
    if (mistake !== undefined) {
      this.#warned = true;
      console.warn(mistake);
    } else this.#findLeftOut(shown).catch(() => {});
  }

  async #findLeftOut(
    shown: Answer<Row> & { asked: ConnectionHeldQuery },
  ): Promise<void> {
    const { rows, asked } = shown;
    const offset = afterShort(shown, asked);
    if (offset === undefined) return;
    const sent = ++this.#draw;
    const { signal } = (this.#question = new AbortController());
    const query = { ...asked, offset, limit: 1 };
    const request = buildRequest(this.#options.columns, query, sent);
    const read = readAnswer<Row>(
      await this.#send(request, signal, query),
      sent,
    );
    if (signal.aborted || read instanceof Error || !isLeftOut(read.rows, rows))
      return;
    this.#warned = true;
    console.warn(leftOutWarning(asked.limit, rows.length, offset));
  }

  // Asks for the last page in place of a page past it, and says whether it did; not for a query no longer held
  #toLastPage(answer: Answer<Row>, asked: ConnectionHeldQuery): boolean {
    const last = lastPage(answer, asked);
    if (last === undefined || asked !== this.query) return false;
    this.query = last;
    this.#loadNow(true);
    return true;
  }

  // Sends the request in the connection's form (the object for JSON, else its bracketed or dotted pairs) and returns the
  // promise of the body
  #send(
    request: ConnectionRequest,
    signal: AbortSignal,
    asked: ConnectionHeldQuery,
  ) {
    const options = this.#options;
    return options.form === "json"
      ? options.send({ request, signal, query: asked })
      : options.send({
          request: toParams(request, options.form === "dotted"),
          signal,
          query: asked,
        });
  }

  // Ends the running request, whose outcome is then dropped as aborted: with an answer on screen the query returns to
  // the one that answer was asked with and no request is sent (CONN-33); with none, the load stops and keeps the query
  // (CONN-34). With nothing running it does nothing (CONN-36).
  readonly oncancel = (): void =>
    untrack(() => {
      if (this.#controller === undefined) return;
      const { busy } = this;
      const drop = this.#detach();
      if (
        busy &&
        // Stryker disable next-line ConditionalExpression: equivalent, busy is set only while an answer is on screen
        this.answer !== undefined
      ) {
        // The rows on screen are that answer's again, so a failure written meanwhile (a refused load) no longer holds
        this.status = "ready";
        this.query = this.answer.asked;
      } else this.status = "stopped";
      // Last: a listener of the signal may start another request
      drop();
    });

  // Takes the running request off, so nothing waits for it, and returns what aborts it
  #detach(): () => void {
    const running = this.#controller;
    this.#controller = undefined;
    this.busy = false;
    return () => running?.abort();
  }

  // A written query read as the helper holds it: its fields, and its settings read under the declared options (none
  // held without them), or the refusal of the first that breaks its type (CONN-53, #1736)
  #read(written: unknown): ConnectionHeldQuery | Error {
    const fields = misfit(written);
    if (fields instanceof Error || this.declared === undefined) return fields;
    const settings = readSettings(
      this.declared,
      (written as ConnectionQuery).searchSettings,
    );
    return settings instanceof Error
      ? settings
      : { ...fields, searchSettings: settings };
  }

  // Whether `next` is the query held in value; a held query whose fields break its type, an initial one refused
  // (CONN-54), is the same as no other, so a valid query written or asked for replaces it
  #unchanged(next: ConnectionHeldQuery): boolean {
    const { query } = this;
    return (
      !(misfit(query) instanceof Error) &&
      !(query === this.#first && this.#search.refused !== undefined) &&
      sameQuery(next, query) &&
      sameSettings(next.searchSettings, query.searchSettings)
    );
  }

  // Sets the query without sending it
  readonly #set = (next: ConnectionHeldQuery): void => {
    this.query = next;
  };

  // A write before mount (in the script, or during a server render) only sets the query; one that differs from a given
  // first page's drops that page, so the mount loads (CONN-51, CONN-52)
  readonly #writeBeforeMount = (next: ConnectionHeldQuery): void => {
    // Stryker disable next-line ConditionalExpression: `true` is equivalent: with no given page, before mount the
    // answer is none and the status "loading", the values this branch sets (an intent in the script only sets the
    // query too)
    if (this.#given) {
      this.#given = false;
      this.answer = undefined;
      this.status = "loading";
      // The page's fault comes first at mount, before the writes refused in the script (CONN-41)
      if (this.#unreadable !== undefined)
        this.#unreported.unshift(this.#unreadable);
    }
    this.#set(next);
  };

  // A write while mounted is refused as an intent is, or sets the query and sends it (CONN-47, CONN-48)
  readonly #writeWhileMounted = (next: ConnectionHeldQuery): void => {
    const refused = refusalOf(this.#options.columns, next);
    if (refused !== undefined) return this.#refuse(refused);
    this.#set(next);
    this.load();
  };

  // What a write does now: `mount` and the unmount replace it
  #write = this.#writeBeforeMount;

  // A refused write or intent is reported at once while mounted, kept for the mount before it, and dropped after
  // unmount (CONN-53, CONN-51)
  #refuse = (error: Error): void => {
    this.#unreported.push(error);
  };

  // The whole query written. Untracked, so a write in an effect never makes the effect depend on the helper's state
  // (CONN-50); an equal query does nothing (CONN-49)
  replace(written: ConnectionQuery): void {
    untrack(() => {
      const next = this.#read(written);
      if (next instanceof Error) return this.#refuse(next);
      if (!this.#unchanged(next)) this.#write(next);
    });
  }

  // Applies an intent's rule to the query held here (the rules are shared with the other helpers) and sends it; a
  // reset also restores the initial search settings, which the shared rules do not know (#1736)
  #apply(intent: QueryIntent): void {
    const ruled: ConnectionHeldQuery = nextQuery(this.query, intent);
    const { reset } = this.#search;
    const next =
      intent.kind === "reset" && reset !== undefined
        ? { ...ruled, searchSettings: reset }
        : ruled;
    this.#sendNext(next);
  }

  // Holds `next` unless it is the query held in value, then loads
  #sendNext(next: ConnectionHeldQuery): void {
    // An intent that changes no field keeps the object, so a reader of `query` sees no change (CONN-46). While not
    // mounted it is a write: it sets the query, and before mount drops a given first page it differs from (CONN-51)
    if (!this.#unchanged(next)) (this.#mounted ? this.#set : this.#write)(next);
    this.load();
  }

  // A page or size the pager's numbers do not allow is refused before the query changes (CONN-53): written first, the
  // pager would show it and the table fault on its numbers
  #turn(intent: Extract<QueryIntent, { kind: "page" | "size" }>): void {
    untrack(() => {
      const refused = pagerMisfit(intent);
      if (refused !== undefined) return this.#refuse(refused);
      this.#apply(intent);
    });
  }

  readonly onpage = (offset: number): void =>
    this.#turn({ kind: "page", offset });

  readonly onsize = (limit: number): void =>
    this.#turn({ kind: "size", limit });

  // A sort, filters or a search that break their type, which only plain JavaScript can pass, are refused as written ones are
  // (CONN-16, CONN-29, CONN-53), null and undefined read as none; only the intent's own field is checked, so a held
  // initial query refused for another field (CONN-54) is still repaired by the intent and reported by load()
  readonly onsort = (next: DataTableSortEntry[]): void => {
    const held = misfit({ sort: next, limit: 1 });
    untrack(() => {
      if (held instanceof Error) return this.#refuse(held);
      const refused = refusal(this.#options.columns, held.sort);
      if (refused !== undefined) return this.#refuse(refused);
      this.#apply({ kind: "sort", sort: held.sort });
    });
  };

  readonly onfilters = (
    next: Readonly<Record<string, DataTableFilterState>>,
  ): void => {
    if (DEV) warnOfNull(next);
    const held = misfit({ filters: next ?? undefined, limit: 1 });
    untrack(() => {
      if (held instanceof Error) return this.#refuse(held);
      const { filters } = held;
      const refused = refusal(this.#options.columns, [], Object.keys(filters));
      if (refused !== undefined) return this.#refuse(refused);
      this.#apply({ kind: "filters", filters });
    });
  };

  readonly onsearch = (text: string): void => {
    const held = misfit({ search: text, limit: 1 });
    untrack(() => {
      if (held instanceof Error) return this.#refuse(held);
      this.#apply({ kind: "search", search: held.search });
    });
  };

  // New search settings, read as a written query's are, go to the first page with the order and the search kept, as
  // a new search does; while no settings are held it does nothing (#1736)
  readonly onsearchsettings = (next: SearchSettings): void => {
    if (this.declared === undefined) return;
    const settings = readSettings(this.declared, next);
    untrack(() => {
      if (settings instanceof Error) return this.#refuse(settings);
      const changed = { ...this.query, searchSettings: settings };
      // Equal settings send nothing and keep the page, unlike a repeated sort or search, which is a retry (#1736)
      if (!this.#unchanged(changed)) this.#sendNext({ ...changed, offset: 0 });
    });
  };

  // Restores the initial sort and clears the filters and the search; the page size is kept (CONN-14). An initial sort
  // no map entry serves is refused as a sort intent is (CONN-16), before the query changes, so a request still running
  // answers under the query it was asked with
  readonly onreset = (): void =>
    untrack(() => {
      const refused = refusal(this.#options.columns, this.#initialSort);
      if (refused !== undefined) return this.#refuse(refused);
      this.#apply({ kind: "reset", sort: this.#initialSort });
    });

  // The page asked for, with the totals of the last answer, also while the next one loads: the pager's numbers, which the table's `pageInfo` gives too (CONN-55)
  position():
    | Pick<
        PaginationQueryProps,
        "offset" | "limit" | "total" | "unfilteredTotal" | "emptyPage"
      >
    | undefined {
    const { answer } = this;
    return (
      answer && {
        offset: this.query.offset,
        limit: this.query.limit,
        total: answer.total,
        unfilteredTotal: answer.unfilteredTotal,
        // Of the page the rows were asked for: nothing is known of the next one while it loads
        ...(!answer.rows.length &&
          answer.asked.offset < answer.total &&
          answer.asked === this.query && { emptyPage: true }),
      }
    );
  }
}

/**
 * Connects `DataTable` and `Pagination` to a server that speaks the DataTables server-side protocol.
 *
 * Call it in a component's script: it registers an `onMount`, which must run while that component initialises, and
 * Svelte does not run it on the server. With `answer` given it shows that page from creation, on the server too, and
 * sends nothing on mount; without it, it sends one request on mount. While mounted it sends one more for each
 * `pager.onpage`, `pager.onsize`, `table.onsort`, `table.onfilters`, `table.onsearch`, `table.onreset`,
 * `table.onretry`, `reload()` and write to `query` that changes it (none when a sort or a filter is refused; before
 * mount an intent only sets the query, which the mount sends), and maps each answer; a later request,
 * `table.oncancel` and unmounting abort the one still running. In development it sends one more after a page with two
 * rows or more, but fewer than the total says it holds, a given `answer` included: for the row after it. A row there
 * that the page does not show is named in the console, once, as the server may have left out rows. It reads `options`
 * when it builds each request, except the query, `answer` and `searchOptions`: these are read once, at creation, and
 * the query is then held by the helper, which `query` reads and writes.
 *
 * `reload()` and the intents can be called from an `$effect`: the effect follows what the application reads in it, never
 * the helper's own state, so an answer or a failure does not run it again. `send` and `onerror` run untracked there too.
 * Reading `pager`, `query` or a `table` value in the effect does make it depend on them; read them inside `untrack`.
 *
 * Read `pager` from the returned object, never destructured from it: it is a getter, so a copy would hold the value it
 * had when it was copied. `table` is a plain object, so `const { table } = connection` is fine; read `table.rows`,
 * `table.status`, `table.busy`, `table.sort`, `table.filters`, `table.search` and `table.pageInfo` from it, not
 * destructured; and so `query`, a getter and a setter.
 */
export function createConnection<Row = unknown>(
  options: ConnectionOptions,
): Connection<Row> {
  const pages = new ServerPages<Row>(options);
  const { onpage, onsize } = pages;
  onMount(() => pages.mount());
  return {
    table: {
      get rows() {
        return pages.answer?.rows ?? [];
      },
      get status() {
        return pages.status;
      },
      get busy() {
        return pages.busy;
      },
      get sort() {
        return pages.query.sort;
      },
      onsort: pages.onsort,
      get filters() {
        return pages.query.filters;
      },
      get search() {
        return pages.query.search;
      },
      get pageInfo() {
        return pages.position();
      },
      searchOptions: pages.declared,
      get searchSettings() {
        return pages.query.searchSettings;
      },
      onsearchsettings: pages.onsearchsettings,
      onfilters: pages.onfilters,
      onsearch: pages.onsearch,
      onreset: pages.onreset,
      oncancel: pages.oncancel,
      onretry: pages.load,
    },
    get pager() {
      const at = pages.position();
      return at && { ...at, onpage, onsize };
    },
    get query(): ConnectionHeldQuery {
      return pages.query;
    },
    set query(written: ConnectionQuery) {
      pages.replace(written);
    },
    reload: pages.load,
  };
}
