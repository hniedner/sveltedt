import { onMount } from "svelte";
import type {
  DataTableFilterState,
  DataTableSortEntry,
  DataTableStatus,
} from "../types.ts";
import { nextQuery } from "../intents.js";
import type { QueryIntent } from "../intents.ts";
import { readAnswer } from "./answer.js";
import type { Answer } from "./answer.ts";
import { buildRequest, refusal, toParams, withDefaults } from "./request.js";
import type {
  Connection,
  ConnectionOptions,
  ConnectionQuery,
  ConnectionRequest,
} from "./types.js";

/**
 * Connects `DataTable` and `Pagination` to a server that speaks the DataTables server-side protocol.
 *
 * Call it in a component's script: it registers an `onMount`, which must run while that component initialises, and
 * Svelte does not run it on the server. With `answer` given it shows that page from creation, on the server too, and
 * sends nothing on mount; without it, it sends one request on mount. It sends one more for each `pager.onpage`,
 * `pager.onsize`, `table.onsort`, `table.onfilters`, `table.onsearch`, `table.onreset`,
 * `table.onretry` and `reload()` (none when a sort or a filter is refused), and maps each answer; a
 * later request, `table.oncancel` and unmounting abort the one still running. It reads `options` when it builds each
 * request, except the query: it is read once, at creation, and then held by the helper.
 *
 * Read `pager` from the returned object, never destructured from it: it is a getter, so a copy would hold the value it
 * had when it was copied. `table` is a plain object, so `const { table } = connection` is fine; read `table.rows`,
 * `table.status`, `table.busy`, `table.sort`, `table.filters` and `table.search` from it, not destructured.
 */
export function createConnection<Row = unknown>(
  options: ConnectionOptions,
): Connection<Row> {
  // The last answer mapped, with the query its request was sent with; none before the first
  let answer = $state.raw<Answer<Row> & { asked: Required<ConnectionQuery> }>();
  let status = $state<DataTableStatus>("loading");
  // True while a request runs with an answer on screen to keep
  let busy = $state(false);
  const initial = withDefaults(options.query);
  let offset = $state(initial.offset);
  let limit = $state(initial.limit);
  // The sort of the query, which a reset restores (CONN-14)
  const initialSort = initial.sort;
  let sort = $state.raw<readonly DataTableSortEntry[]>(initialSort);
  let filters = $state.raw<Readonly<Record<string, DataTableFilterState>>>(
    initial.filters,
  );
  let search = $state(initial.search);
  // The draw of the last request sent, 0 before the first; a given answer counts as draw 1 (CONN-40)
  // Whether a first page was given, read once: the mount below follows what creation did
  const given = options.answer !== undefined;
  let draw = given ? 1 : 0;
  // The controller of the request now running; none once it settled
  let controller: AbortController | undefined;
  // Sends the request in the connection's form (the object for JSON, else its bracketed or dotted pairs) and returns the
  // promise of the body
  const send = (request: ConnectionRequest, signal: AbortSignal) =>
    options.form === "json"
      ? options.send({ request, signal })
      : options.send({
          request: toParams(request, options.form === "dotted"),
          signal,
        });
  function load(): void {
    const refused = refusal(options.columns, sort, Object.keys(filters));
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
      // Not busy, even when a load refused while a busy request ran left it set (CONN-23)
      status = "loading";
      busy = false;
    }
    const asked = { sort, filters, search, offset, limit };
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
      void send(request, signal).then((body) => {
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
  // Applies an intent's rule to the query held here (the rules are shared with the other helpers) and sends it
  function apply(intent: QueryIntent): void {
    ({ sort, filters, search, offset, limit } = nextQuery(
      { sort, filters, search, offset, limit },
      intent,
    ));
    load();
  }
  const onpage = (next: number): void => apply({ kind: "page", offset: next });
  function onsort(next: DataTableSortEntry[]): void {
    const refused = refusal(options.columns, next);
    if (refused !== undefined) return options.onerror(refused);
    apply({ kind: "sort", sort: next });
  }
  function onfilters(
    next: Readonly<Record<string, DataTableFilterState>>,
  ): void {
    const refused = refusal(options.columns, [], Object.keys(next));
    if (refused !== undefined) return options.onerror(refused);
    apply({ kind: "filters", filters: next });
  }
  const onsearch = (text: string): void =>
    apply({ kind: "search", search: text });
  // Restores the initial sort and clears the filters and the search; the page size is kept (CONN-14)
  const onreset = (): void => apply({ kind: "reset", sort: initialSort });
  const onsize = (size: number): void => apply({ kind: "size", limit: size });
  // Ends the running request, whose outcome is then dropped as aborted: with an answer on screen the query returns to
  // the one that answer was asked with and no request is sent (CONN-33); with none, the load stops and keeps the query
  // (CONN-34). With nothing running it does nothing (CONN-36).
  function oncancel(): void {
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
      sort = answer.asked.sort;
      filters = answer.asked.filters;
      search = answer.asked.search;
      offset = answer.asked.offset;
      limit = answer.asked.limit;
    } else status = "stopped";
  }
  // The failure of a given answer, or of a query it cannot send, reported at mount: never on the server (CONN-41)
  let unreported: Error | undefined;
  if (given) {
    const asked = { sort, filters, search, offset, limit };
    const read =
      refusal(options.columns, sort, Object.keys(filters)) ??
      readAnswer<Row>(options.answer, undefined);
    if (read instanceof Error) {
      status = "failed";
      unreported = read;
    } else {
      answer = { ...read, asked };
      status = "ready";
    }
  }
  onMount(() => {
    if (!given) load();
    else if (unreported !== undefined) options.onerror(unreported);
    return () => controller?.abort();
  });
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
        return sort;
      },
      onsort,
      get filters() {
        return filters;
      },
      get search() {
        return search;
      },
      onfilters,
      onsearch,
      onreset,
      oncancel,
      onretry: load,
    },
    get pager() {
      return (
        answer && {
          offset,
          limit,
          total: answer.total,
          unfilteredTotal: answer.unfilteredTotal,
          onpage,
          onsize,
        }
      );
    },
    reload: load,
  };
}
