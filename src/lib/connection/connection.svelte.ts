import { onMount } from "svelte";
import type {
  DataTableFilterState,
  DataTableSortEntry,
  DataTableStatus,
} from "../types.ts";
import { nextFilters, nextQuery } from "../intents.js";
import type { QueryIntent } from "../intents.ts";
import { readAnswer } from "./answer.js";
import type { Answer } from "./answer.ts";
import { buildRequest, servedIndex, toParams } from "./request.js";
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
 * Svelte does not run it on the server. It sends one request on mount and one more for each `pager.onpage`,
 * `pager.onsize`, `table.onsort`, `table.onfilter`, `table.onclearfilter`, `table.onclearfilters`, `table.onsearch`,
 * `table.onreset`, `table.onretry` and `reload()` (none when a sort or a filter is refused), and maps each answer; a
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
  let offset = $state(options.query.offset ?? 0);
  let limit = $state(options.query.limit);
  // The sort of the query, which a reset restores (CONN-14)
  const initialSort = options.query.sort ?? [];
  let sort = $state.raw<readonly DataTableSortEntry[]>(initialSort);
  let filters = $state.raw<Readonly<Record<string, DataTableFilterState>>>(
    options.query.filters ?? {},
  );
  let search = $state(options.query.search ?? "");
  // The draw of the last request sent, 0 before the first
  let draw = 0;
  // The controller of the request now running; none once it settled
  let controller: AbortController | undefined;
  // The refusal when an entry of `entries`, or an id of `ids`, names a column that no map entry serves; none otherwise
  function refusal(
    entries: readonly DataTableSortEntry[],
    ids: readonly string[] = [],
  ): Error | undefined {
    const entry = entries.find((e) => servedIndex(options.columns, e.id) < 0);
    if (entry !== undefined)
      return new Error(
        `No column map entry serves the sort's column id ${JSON.stringify(entry.id)}.`,
      );
    const id = ids.find((key) => servedIndex(options.columns, key) < 0);
    if (id === undefined) return undefined;
    return new Error(
      `No column map entry serves the filter's column id ${JSON.stringify(id)}.`,
    );
  }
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
    const refused = refusal(sort, Object.keys(filters));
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
    const refused = refusal(next);
    if (refused !== undefined) return options.onerror(refused);
    apply({ kind: "sort", sort: next });
  }
  function onfilter(change: { id: string; state: DataTableFilterState }): void {
    const refused = refusal([], [change.id]);
    if (refused !== undefined) return options.onerror(refused);
    apply({
      kind: "filters",
      filters: nextFilters(filters, change.id, change.state),
    });
  }
  const onclearfilter = (change: { id: string }): void =>
    apply({ kind: "filters", filters: nextFilters(filters, change.id, null) });
  const onclearfilters = (): void => apply({ kind: "filters", filters: {} });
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
  onMount(() => {
    load();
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
      onfilter,
      onclearfilter,
      onclearfilters,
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
