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
} from "../intents.js";
import type { HeldQuery, QueryIntent } from "../intents.ts";
import { isObject } from "../checks.js";
import { readAnswer } from "./answer.js";
import type { Answer } from "./answer.ts";
import { buildRequest, refusal, refusalOf, toParams } from "./request.js";
import { initialSearch, readSettings, sameSettings } from "./settings.js";
import type { SearchSettings } from "./settings.ts";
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

/**
 * Connects `DataTable` and `Pagination` to a server that speaks the DataTables server-side protocol.
 *
 * Call it in a component's script: it registers an `onMount`, which must run while that component initialises, and
 * Svelte does not run it on the server. With `answer` given it shows that page from creation, on the server too, and
 * sends nothing on mount; without it, it sends one request on mount. While mounted it sends one more for each
 * `pager.onpage`, `pager.onsize`, `table.onsort`, `table.onfilters`, `table.onsearch`, `table.onreset`,
 * `table.onretry`, `reload()` and write to `query` that changes it (none when a sort or a filter is refused; before
 * mount an intent only sets the query, which the mount sends), and maps each answer; a later request,
 * `table.oncancel` and unmounting abort the one still running. It reads `options` when it builds each request,
 * except the query, `answer` and `searchOptions`: these are read once, at creation, and the query is then held by the
 * helper, which `query` reads and writes.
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
  // The last answer mapped, with the query its request was sent with; none before the first
  let answer = $state.raw<Answer<Row> & { asked: ConnectionHeldQuery }>();
  let status = $state<DataTableStatus>("loading");
  // True while a request runs with an answer on screen to keep
  let busy = $state(false);
  // The current query, one object replaced as a whole, so a read gets the same object until it changes (CONN-46). Not
  // a `$derived` over five fields: on the server a derived created during the render is computed once, so a write in
  // the script would not reach it, and after unmount a derived is no longer recomputed
  const start = holdStart(options);
  const { first, notObject, search } = start;
  // The declared search options, none when not given or refused (#1736)
  const declared = search.declared;
  let query = $state.raw<ConnectionHeldQuery>(first);
  // The refusal of the query held now: the initial value's own while it stands, so a query that is no object is
  // named as such (CONN-54), and so are initial settings that break their type
  const refusalNow = (): Error | undefined =>
    query === first
      ? (notObject ?? refusalOf(options.columns, query) ?? search.refused)
      : refusalOf(options.columns, query);
  // The sort of the query, which a reset restores (CONN-14), a copy of its own so a change to the sort shown does not
  // reach it (CONN-57); none when it breaks its type, so a reset can recover from an initial query refused by CONN-54
  const initialSort =
    misfit({ sort: first.sort, limit: 1 }) instanceof Error
      ? []
      : copySort(first.sort);
  // Whether a first page was given and still answers the query: the mount below follows what creation did, unless a
  // different query written before it dropped the page (CONN-52)
  let given = start.given;
  // The draw of the last request sent, 0 before the first; a given answer counts as draw 1 (CONN-40)
  let draw = given ? 1 : 0;
  // The controller of the request now running; none once it settled
  let controller: AbortController | undefined;
  // Sends the request in the connection's form (the object for JSON, else its bracketed or dotted pairs) and returns the
  // promise of the body
  const send = (
    request: ConnectionRequest,
    signal: AbortSignal,
    asked: ConnectionHeldQuery,
  ) =>
    options.form === "json"
      ? options.send({ request, signal, query: asked })
      : options.send({
          request: toParams(request, options.form === "dotted"),
          signal,
          query: asked,
        });
  // Requests are sent only while mounted: before mount (in the script, or during a server render) the mount sends the
  // query, and after unmount nothing is left to show an answer (CONN-51). Untracked, as every intent below is from the
  // point where it has read its own argument: an effect that calls one follows the application's state, never the
  // helper's, whose change by the answer would run it again (CONN-50, #1755)
  let mounted = false;
  const load = (): void =>
    untrack(() => {
      if (mounted) loadNow();
    });
  function loadNow(): void {
    const refused = refusalNow();
    if (refused !== undefined) {
      status = "failed";
      options.onerror(refused);
      return;
    }
    const sent = ++draw;
    controller?.abort();
    controller = new AbortController();
    if (status === "ready") busy = true;
    else {
      // Not busy, even when a load refused while a busy request ran left it set (CONN-23): every intent and write is
      // refused before the query changes, so that takes a column map changed in place (onerror's stated limit)
      status = "loading";
      busy = false;
    }
    const asked = query;
    const request = buildRequest(options.columns, asked, sent);
    const { signal } = controller;
    // A request that fails for any reason ends the same way: not busy, `'failed'`, then one call of `onerror`. The
    // outcome of a request whose signal was aborted (superseded, or running at unmount) is dropped.
    const fail = (reason: unknown): void => {
      if (signal.aborted) return;
      controller = undefined;
      busy = false;
      status = "failed";
      options.onerror(reason);
    };
    try {
      void send(request, signal, asked).then((body) => {
        if (signal.aborted) return;
        const read = readAnswer<Row>(body, sent);
        if (read instanceof Error) return fail(read);
        controller = undefined;
        busy = false;
        answer = { ...read, asked };
        status = "ready";
      }, fail);
    } catch (thrown) {
      fail(thrown);
    }
  }
  // A written query read as the helper holds it: its fields, and its settings read under the declared options (none
  // held without them), or the refusal of the first that breaks its type (CONN-53, #1736)
  function held(written: unknown): ConnectionHeldQuery | Error {
    const fields = misfit(written);
    if (fields instanceof Error || declared === undefined) return fields;
    const settings = readSettings(
      declared,
      (written as ConnectionQuery).searchSettings,
    );
    return settings instanceof Error
      ? settings
      : { ...fields, searchSettings: settings };
  }
  // Whether `next` is the query held in value; a held query whose fields break its type, an initial one refused
  // (CONN-54), is the same as no other, so a valid query written or asked for replaces it
  const unchanged = (next: ConnectionHeldQuery): boolean =>
    !(misfit(query) instanceof Error) &&
    !(query === first && search.refused !== undefined) &&
    sameQuery(next, query) &&
    sameSettings(next.searchSettings, query.searchSettings);
  // Applies an intent's rule to the query held here (the rules are shared with the other helpers) and sends it; a
  // reset also restores the initial search settings, which the shared rules do not know (#1736)
  function apply(intent: QueryIntent): void {
    const ruled: ConnectionHeldQuery = nextQuery(query, intent);
    const next =
      intent.kind === "reset" && search.reset !== undefined
        ? { ...ruled, searchSettings: search.reset }
        : ruled;
    sendNext(next);
  }
  // Holds `next` unless it is the query held in value, then loads
  function sendNext(next: ConnectionHeldQuery): void {
    // An intent that changes no field keeps the object, so a reader of `query` sees no change (CONN-46). While not
    // mounted it is a write: it sets the query, and before mount drops a given first page it differs from (CONN-51)
    if (!unchanged(next)) (mounted ? set : write)(next);
    load();
  }
  // A page or size the pager's numbers do not allow is refused before the query changes (CONN-53): written first, the
  // pager would show it and the table fault on its numbers
  function turn(intent: Extract<QueryIntent, { kind: "page" | "size" }>): void {
    untrack(() => {
      const refused = pagerMisfit(intent);
      if (refused !== undefined) return refuse(refused);
      apply(intent);
    });
  }
  const onpage = (offset: number): void => turn({ kind: "page", offset });
  // A sort, filters or a search that break their type, which only plain JavaScript can pass, are refused as written ones are
  // (CONN-16, CONN-29, CONN-53), null and undefined read as none; only the intent's own field is checked, so a held
  // initial query refused for another field (CONN-54) is still repaired by the intent and reported by load()
  function onsort(next: DataTableSortEntry[]): void {
    const held = misfit({ sort: next, limit: 1 });
    untrack(() => {
      if (held instanceof Error) return refuse(held);
      const refused = refusal(options.columns, held.sort);
      if (refused !== undefined) return refuse(refused);
      apply({ kind: "sort", sort: held.sort });
    });
  }
  function onfilters(
    next: Readonly<Record<string, DataTableFilterState>>,
  ): void {
    const held = misfit({ filters: next, limit: 1 });
    untrack(() => {
      if (held instanceof Error) return refuse(held);
      const refused = refusal(options.columns, [], Object.keys(held.filters));
      if (refused !== undefined) return refuse(refused);
      apply({ kind: "filters", filters: held.filters });
    });
  }
  function onsearch(text: string): void {
    const held = misfit({ search: text, limit: 1 });
    untrack(() => {
      if (held instanceof Error) return refuse(held);
      apply({ kind: "search", search: held.search });
    });
  }
  // New search settings, read as a written query's are, go to the first page with the order and the search kept, as
  // a new search does; while no settings are held it does nothing (#1736)
  function onsearchsettings(next: SearchSettings): void {
    if (declared === undefined) return;
    const settings = readSettings(declared, next);
    untrack(() => {
      if (settings instanceof Error) return refuse(settings);
      const changed = { ...query, searchSettings: settings };
      // Equal settings send nothing and keep the page, unlike a repeated sort or search, which is a retry (#1736)
      if (!unchanged(changed)) sendNext({ ...changed, offset: 0 });
    });
  }
  // Restores the initial sort and clears the filters and the search; the page size is kept (CONN-14). An initial sort
  // no map entry serves is refused as a sort intent is (CONN-16), before the query changes, so a request still running
  // answers under the query it was asked with
  function onreset(): void {
    untrack(() => {
      const refused = refusal(options.columns, initialSort);
      if (refused !== undefined) return refuse(refused);
      apply({ kind: "reset", sort: initialSort });
    });
  }
  const onsize = (limit: number): void => turn({ kind: "size", limit });
  // Ends the running request, whose outcome is then dropped as aborted: with an answer on screen the query returns to
  // the one that answer was asked with and no request is sent (CONN-33); with none, the load stops and keeps the query
  // (CONN-34). With nothing running it does nothing (CONN-36).
  function oncancel(): void {
    untrack(() => {
      if (controller === undefined) return;
      controller.abort();
      controller = undefined;
      if (
        busy &&
        // Stryker disable next-line ConditionalExpression: equivalent, busy is set only while an answer is on screen
        answer !== undefined
      ) {
        busy = false;
        // The rows on screen are that answer's again, so a failure written meanwhile (a refused load) no longer holds
        status = "ready";
        query = answer.asked;
      } else status = "stopped";
    });
  }
  // The failures reported at mount, never on the server, in this order: a given answer that cannot be read (CONN-41),
  // then each write refused before mount (CONN-53); a refused initial query follows them
  // Declared search options that break their type are reported at mount, after a given page's fault (CONN-41): the
  // helper then holds no settings (#1736)
  const unreported: Error[] = [...search.refusedOptions];
  // The refusal of a query a given answer cannot answer, reported at mount unless a write replaced the query (CONN-41)
  const sendable = (): Error | undefined => refusalNow();
  // A given page that could not be read under a refused query, reported only if a write replaces that query
  let unreadable: Error | undefined;
  // Shows a given answer from creation, or the failed state when it cannot be read or its query cannot be sent
  function showGiven(): void {
    const asked = query;
    const refused = sendable();
    // Read whether or not the query is refused: a page that cannot be read is the server load's fault. Under a refused
    // query the mount reports the refusal alone (CONN-41: once), unless a write replaces that query, which reports the
    // page instead (CONN-52)
    const read = readAnswer<Row>(options.answer, undefined);
    if (read instanceof Error) {
      if (refused === undefined) unreported.push(read);
      else unreadable = read;
    }
    if (refused !== undefined || read instanceof Error) status = "failed";
    else {
      answer = { ...read, asked };
      status = "ready";
    }
  }
  if (given) showGiven();

  // Sets the query without sending it
  const set = (next: ConnectionHeldQuery): void => {
    query = next;
  };
  // A write before mount (in the script, or during a server render) only sets the query; one that differs from a given
  // first page's drops that page, so the mount loads (CONN-51, CONN-52)
  let write = (next: ConnectionHeldQuery): void => {
    // Stryker disable next-line ConditionalExpression: `true` is equivalent: with no given page, before mount the
    // answer is none and the status "loading", the values this branch sets (an intent in the script only sets the
    // query too)
    if (given) {
      given = false;
      answer = undefined;
      status = "loading";
      // The page's fault comes first at mount, before the writes refused in the script (CONN-41)
      if (unreadable !== undefined) unreported.unshift(unreadable);
    }
    set(next);
  };
  // A write while mounted is refused as an intent is, or sets the query and sends it (CONN-47, CONN-48)
  function submit(next: ConnectionHeldQuery): void {
    const refused = refusalOf(options.columns, next);
    if (refused !== undefined) return refuse(refused);
    set(next);
    load();
  }
  // A refused write or intent is reported at once while mounted, kept for the mount before it, and dropped after
  // unmount (CONN-53, CONN-51)
  let refuse = (error: Error): void => {
    unreported.push(error);
  };
  onMount(() => {
    mounted = true;
    write = submit;
    refuse = (error) => options.onerror(error);
    for (const error of unreported) options.onerror(error);
    if (!given) load();
    else {
      const refused = sendable();
      if (refused !== undefined) options.onerror(refused);
    }
    return () => {
      // After unmount a write only sets the query, and a refused one changes nothing
      write = set;
      refuse = () => {};
      mounted = false;
      controller?.abort();
    };
  });
  // Where the page shown stands: the pager's numbers, which the table's `pageInfo` gives too (CONN-55)
  const position = ():
    | Pick<
        PaginationQueryProps,
        "offset" | "limit" | "total" | "unfilteredTotal"
      >
    | undefined =>
    answer && {
      offset: query.offset,
      limit: query.limit,
      total: answer.total,
      unfilteredTotal: answer.unfilteredTotal,
    };
  return {
    table: {
      get rows() {
        return answer?.rows ?? [];
      },
      get status() {
        return status;
      },
      get busy() {
        return busy;
      },
      get sort() {
        return query.sort;
      },
      onsort,
      get filters() {
        return query.filters;
      },
      get search() {
        return query.search;
      },
      get pageInfo() {
        return position();
      },
      searchOptions: declared,
      get searchSettings() {
        return query.searchSettings;
      },
      onsearchsettings,
      onfilters,
      onsearch,
      onreset,
      oncancel,
      onretry: load,
    },
    get pager() {
      const at = position();
      return at && { ...at, onpage, onsize };
    },
    get query(): ConnectionHeldQuery {
      return query;
    },
    // Untracked, so a write in an effect never makes the effect depend on the helper's state (CONN-50); an equal query
    // does nothing (CONN-49)
    set query(written: ConnectionQuery) {
      untrack(() => {
        const next = held(written);
        if (next instanceof Error) return refuse(next);
        if (!unchanged(next)) write(next);
      });
    },
    reload: load,
  };
}
