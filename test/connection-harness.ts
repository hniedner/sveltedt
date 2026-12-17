import { render } from "@testing-library/svelte";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tick } from "svelte";
import { vi } from "vitest";
import Probe from "./ConnectionProbe.svelte";
import type {
  Connection,
  ConnectionColumn,
  ConnectionJsonOptions,
  ConnectionOptions,
  ConnectionParamsOptions,
  ConnectionQuery,
  ConnectionRequest,
} from "../src/lib/connection/index.ts";
import type { DataTableColumnState, DataTableQuery } from "../src/lib/types.ts";

// The harness of the connection helper's tests (spec/connection.md, Conventions): the examples M, Q0, A1 and D, and
// the probe mounted with a recording `send`. Shared by the test files of sections 1 to 3 and of section 4.

// The map M and the initial query Q0 of spec/connection.md (the server knows the columns by data and name)
export const M: ConnectionColumn[] = [
  { data: "name", name: "n", id: "name" },
  { data: "code", name: "c", id: "code" },
  { data: "status", name: "s", id: "status" },
];
export const Q0: ConnectionOptions["query"] = {
  sort: [{ id: "name", direction: "asc" }],
  limit: 10,
};

// The rows D of A1, each shown by its name
export const D = Array.from({ length: 10 }, (_, i) => ({
  id: `r${i}`,
  name: `Row ${i}`,
}));
export type Row = (typeof D)[number];
export type Body = Record<string, unknown>;
// The answer A1, with the given fields replaced or added
export const A1 = (fields: Body = {}): Body => ({
  draw: 1,
  recordsTotal: 1000,
  recordsFiltered: 57,
  data: D,
  ...fields,
});
// A1 without the given field
export const A1without = (field: string): Body => {
  const body = A1();
  delete body[field];
  return body;
};

// Renders the probe with the options `make` builds around a `send` that records its calls, each settled only by
// `answer`, and an `onerror` that records its calls; `connection` is what the helper returned
export function run<Send>(
  makeSend: (pending: () => Promise<unknown>) => Send,
  make: (
    send: Send,
    onerror: ConnectionOptions["onerror"],
  ) => ConnectionOptions,
  // What each call of `onerror` also does, given the connection (it exists before the helper's first request)
  onError?: (connection: Connection<Row>) => void,
  // `inScript` runs in the probe's script, right after the helper returns; `follow` and `columnState` are the probe's
  // props of those names
  probe: {
    inScript?: (connection: Connection<Row>) => void;
    follow?: () => DataTableQuery;
    columnState?: DataTableColumnState;
  } = {},
) {
  const settle: {
    resolve: (body: unknown) => void;
    reject: (reason: unknown) => void;
  }[] = [];
  const send = makeSend(
    () => new Promise((resolve, reject) => settle.push({ resolve, reject })),
  );
  // The settle of call `n`; a test that settles a call `send` never got has a wrong index, which must not pass as
  // "the answer changed nothing"
  const unsent = (n: number) => {
    const call = settle[n];
    if (call === undefined)
      throw new Error(
        `could not check: send was called ${settle.length} times, there is no call ${n}`,
      );
    return call;
  };
  let connected: Connection<Row> | undefined;
  // How many times `onerror` had been called when the probe's script handed over the connection and ran `inScript`
  // (-1: not yet)
  let errorsAtConnect = -1;
  const onerror = vi.fn<ConnectionOptions["onerror"]>(() => {
    if (connected !== undefined) onError?.(connected);
  });
  const options = make(send, onerror);
  const { unmount } = render(Probe, {
    options,
    onconnect: (connection: Connection<Row>) => {
      connected = connection;
      probe.inScript?.(connection);
      errorsAtConnect = onerror.mock.calls.length;
    },
    follow: probe.follow,
    columnState: probe.columnState,
  });
  // A test whose options replace `send` or `onerror` gets no spy of this harness for it: the helper never calls it
  const own = <T>(name: "send" | "onerror", spy: T): T => {
    if ((options as Record<string, unknown>)[name] !== spy)
      throw new Error(
        `could not check: the options replace ${name}, so the harness's spy is never called; read your own`,
      );
    return spy;
  };
  return {
    get send() {
      return own("send", send);
    },
    get onerror() {
      return own("onerror", onerror);
    },
    unmount,
    errorsAtConnect: () => errorsAtConnect,
    // Settles the call of `send` with index `n` with `body`, then lets the probe update
    answer: async (n: number, body: unknown) => {
      unsent(n).resolve(body);
      await tick();
    },
    // Rejects call `n` with `reason`, then lets the probe update
    fail: async (n: number, reason: unknown) => {
      unsent(n).reject(reason);
      await tick();
    },
    get connection(): Connection<Row> {
      if (connected === undefined)
        throw new Error("the probe gave no connection");
      return connected;
    },
  };
}
export function mount(
  options: Partial<ConnectionParamsOptions> = {},
  onError?: (connection: Connection<Row>) => void,
  probe?: Parameters<typeof run>[3],
) {
  return run(
    (pending) => vi.fn<ConnectionParamsOptions["send"]>(pending),
    (send, onerror) => ({ send, onerror, columns: M, query: Q0, ...options }),
    onError,
    probe,
  );
}
// As `mount`, for the JSON form: `send` receives the plain object
export function mountJson(options: Partial<ConnectionJsonOptions> = {}) {
  return run(
    (pending) => vi.fn<ConnectionJsonOptions["send"]>(pending),
    (send, onerror) => ({
      form: "json",
      send,
      onerror,
      columns: M,
      query: Q0,
      ...options,
    }),
  );
}

// CONN-37's fixture set, the file datatables-backend's gate reads: its map and, for each state, the query and the
// request recorded in each form (the pairs in the order sent and the form-encoded text, or the plain object)
export const FIXTURE = join(
  import.meta.dirname,
  "fixtures/connection-requests.json",
);
export interface RecordedParams {
  pairs: [string, string][];
  body: string;
}
export interface RecordedState {
  name: string;
  query: ConnectionQuery;
  bracketed: RecordedParams;
  dotted: RecordedParams;
  json: ConnectionRequest;
}
export const recorded = (): {
  columns: ConnectionColumn[];
  states: RecordedState[];
} =>
  JSON.parse(readFileSync(FIXTURE, "utf8")) as {
    columns: ConnectionColumn[];
    states: RecordedState[];
  };
