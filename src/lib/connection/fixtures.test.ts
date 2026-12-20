import { render } from "@testing-library/svelte";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../../test/console-spy.ts";
import Probe from "../../../test/ConnectionProbe.svelte";
import { FIXTURE } from "../../../test/connection-harness.ts";
import { createConnectionRequest } from "./index.ts";
import type {
  Connection,
  ConnectionColumn,
  ConnectionOptions,
  ConnectionQuery,
} from "./index.ts";

// The fixture set of CONN-37: datatables-backend's gate reads this file at a pinned commit. Rewrite it with
// `pnpm test src/lib/connection/fixtures.test.ts -u` and review the diff.

// The map M, and a fourth entry without name or id whose booleans are false
const COLUMNS: ConnectionColumn[] = [
  { data: "name", name: "n", id: "name" },
  { data: "code", name: "c", id: "code" },
  { data: "status", name: "s", id: "status" },
  { data: "note", searchable: false, orderable: false },
];
const nameAsc = [{ id: "name", direction: "asc" }] as const;
const status = (...selected: string[]) => ({
  status: { kind: "categorical" as const, selected },
});

// One state of CONN-37's example table: Q0 with the given parts replaced
const state = (name: string, query: Partial<ConnectionQuery> = {}) => ({
  name,
  query: {
    sort: nameAsc,
    filters: {},
    search: "",
    offset: 0,
    limit: 10,
    ...query,
  } satisfies ConnectionQuery,
});

// The states of CONN-37's example table, in its order
const STATES = [
  state("first page"),
  state("a later page and another page size", { offset: 50, limit: 25 }),
  state("a sort", { sort: [{ id: "code", direction: "desc" }] }),
  state("a two-key sort", {
    sort: [
      { id: "code", direction: "desc" },
      { id: "name", direction: "asc" },
    ],
  }),
  state("no sort", { sort: [] }),
  state("a column text filter", {
    filters: { name: { kind: "text", text: "Beta" } },
  }),
  state("a categorical filter", { filters: status("active", "inactive") }),
  state("a categorical value holding |", { filters: status("a|b") }),
  state("categorical values with escaped characters", {
    filters: status("a.b", "x-(1)", "*+?[]{}\\$^"),
  }),
  state("the empty option alone", { filters: status("") }),
  state("the empty option with a value", { filters: status("active", "") }),
  state("a global search", { search: "beta" }),
  state("white space kept", {
    filters: {
      name: { kind: "text", text: "  Beta  Gamma " },
      ...status(" x  y "),
    },
    search: " a b ",
  }),
  state("characters form encoding changes", {
    filters: { name: { kind: "text", text: "Zoë" } },
    search: "a+b&c=d%",
  }),
];

const errors = useConsoleErrors();

// The request `send` receives on mount for the state in `form`; the probe's table must accept the state
function sent(
  { name, query }: (typeof STATES)[number],
  form: "bracketed" | "dotted" | "json",
): unknown {
  const send = vi.fn(() => new Promise<never>(() => {}));
  const { unmount } = render(Probe, {
    options: {
      form,
      send,
      onerror: vi.fn(),
      columns: COLUMNS,
      query,
    } as ConnectionOptions,
    onconnect: () => {},
  });
  unmount();
  expect(errors(), `${name}, ${form}`).toEqual([]);
  expect(send).toHaveBeenCalledTimes(1);
  return (send.mock.calls[0] as unknown as [{ request: unknown }])[0].request;
}

// The pairs in the order sent and the form-encoded text, as `URLSearchParams.toString()` writes it
const params = (request: unknown) => {
  const p = request as URLSearchParams;
  return { pairs: [...p.entries()], body: p.toString() };
};

// The plain object the pairs stand for: each key split at `[`, `]` and `.`, a number naming a list index, every value
// text; and the JSON form with its numbers and booleans as text and without an empty `order` (no sort sends no key),
// to compare with it
function parsed(pairs: [string, string][]): unknown {
  const root: Record<string, unknown> = {};
  for (const [key, value] of pairs) {
    const path = key.match(/[^.[\]]+/g) ?? [];
    let node = root;
    path.slice(0, -1).forEach((part, i) => {
      node[part] ??= /^\d+$/.test(path[i + 1] ?? "") ? [] : {};
      node = node[part] as Record<string, unknown>;
    });
    node[path.at(-1) ?? ""] = value;
  }
  return root;
}
const asText = (json: unknown): unknown =>
  JSON.parse(JSON.stringify(json), (k, v: unknown) =>
    typeof v === "number" || typeof v === "boolean"
      ? String(v)
      : k === "order" && Array.isArray(v) && v.length === 0
        ? undefined
        : v,
  );

// The file's text: JSON with two spaces, each `[key, value]` pair on one line so that its diff reads one line per pair
const fileText = (set: unknown): string =>
  `${JSON.stringify(set, null, 2).replace(
    /\[\n\s+("(?:[^"\\]|\\.)*"),\n\s+("(?:[^"\\]|\\.)*")\n\s+\]/g,
    "[$1, $2]",
  )}\n`;

// @spec("CONN-37")
describe("CONN-37", () => {
  it("the requests sent on mount equal the checked-in fixture set", async () => {
    const set = {
      statement: "CONN-37",
      columns: COLUMNS,
      states: STATES.map((state) => ({
        name: state.name,
        query: state.query,
        bracketed: params(sent(state, "bracketed")),
        dotted: params(sent(state, "dotted")),
        json: sent(state, "json"),
      })),
    };
    // Each of the other two forms parses to the JSON form, as the statement says of the file
    for (const { bracketed, dotted, json } of set.states) {
      expect(parsed(bracketed.pairs)).toEqual(asText(json));
      expect(parsed(dotted.pairs)).toEqual(asText(json));
    }
    await expect(fileText(set)).toMatchFileSnapshot(FIXTURE);
  });
});

// The answer set of CONN-38: datatables-backend's answers to the requests of CONN-37, copied byte for byte from that
// repository at its pin (hniedner/datatables-backend v1.6.0, commit c0e801c9d47c27f5d44e0976af22b3ee2e40b9f4,
// tests/fixtures/sveltedt/answers.json). The pin is a full commit hash, moved on purpose only, never a branch; it moved
// to v1.6.0 on 2026-12-19 for its ranked answers (#1731). To take a new set: copy the file from the new pin, then update
// this checksum and the commit above.
const ANSWERS = "../../../test/fixtures/datatables-backend-answers.json";
const PINNED_SHA256 =
  "7c0971d34f27a6373475b94ea7a6e45a7023c0d6f567671f84468a5dd6502ce3";
// The queries of the answer set's ranked requests, in its order: a search the server answers with a ranked list of
// row keys, the rows coming in the list's order while the request carries no order (#1730)
const RANKED = [
  state("a search answered by a list, no order", {
    search: "greek letters",
    sort: [],
  }),
  state("the same, ordered by n", { search: "greek letters" }),
  state("a search answered by an empty list", {
    search: "nothing alike",
    sort: [],
  }),
];
// datatables-backend's user-error codes (its own PRD-E2, not this repository's), in the order of CONN-38's example
// table
const CODES = [
  "invalid_filter",
  "invalid_character",
  "value_too_long",
  "too_many_words",
  "request_too_large",
  "invalid_date",
  "invalid_number",
  "page_out_of_range",
];

// The file's bytes, and their checksum
const bytes = (path: string): Buffer =>
  readFileSync(
    isAbsolute(path) ? path : fileURLToPath(new URL(path, import.meta.url)),
  );
const sha256 = (path: string): string =>
  createHash("sha256").update(bytes(path)).digest("hex");

interface Reply {
  status: number;
  body: {
    data?: unknown;
    recordsFiltered?: number;
    recordsTotal?: number;
    error?: unknown;
  };
}
interface AnswerSet {
  requests: { sha256: string };
  answers: (Reply & { state: string })[];
  refusals: (Reply & { refusal: string })[];
  ranked: (Reply & { ranked: string; request: unknown })[];
}

// The connection after its first request, over the map `columns` (CONN-38's by default), was answered by `reply`
// through a transport that, as a real `send` does, resolves with the body of a 2xx status and rejects for any
// other. The request is CONN-38's first state, sorted by `name`: the answer is read the same for any request with
// draw 1
async function answered(
  { status, body }: Reply,
  columns: readonly ConnectionColumn[] = COLUMNS,
) {
  const rejection = new Error(`HTTP ${status}`);
  const send = vi.fn(() =>
    status >= 200 && status < 300
      ? Promise.resolve(body)
      : Promise.reject(rejection),
  );
  const onerror = vi.fn();
  let connection: Connection<unknown> | undefined;
  const { unmount } = render(Probe, {
    options: {
      form: "json",
      send,
      onerror,
      columns,
      query: STATES[0].query,
    } as ConnectionOptions,
    onconnect: (c: Connection<unknown>) => (connection = c),
  });
  // The answer is mapped once the first load ends (`busy` is false from the mount, so it would wait for nothing), and
  // the table draws it at Svelte's next flush, before the console is read
  await vi.waitFor(() => expect(connection?.table.status).not.toBe("loading"));
  await tick();
  expect(errors()).toEqual([]);
  const { table, pager } = connection as Connection<unknown>;
  const seen = { table: { ...table }, pager: pager && { ...pager } };
  unmount();
  return { ...seen, onerror, rejection };
}

// @spec("CONN-38")
describe("CONN-38", () => {
  const set = JSON.parse(bytes(ANSWERS).toString("utf8")) as AnswerSet;

  it("the answer set is the copy at its pin (else copy it again from the pin)", () => {
    expect(sha256(ANSWERS)).toBe(PINNED_SHA256);
  });
  it("the answer set answers CONN-37's current requests (else datatables-backend answers them again)", () => {
    expect(set.requests.sha256).toBe(sha256(FIXTURE));
  });
  it("the answers and refusals are those of the statement's table, in its order", () => {
    expect(set.answers.map((a) => [a.state, a.status])).toEqual(
      STATES.map((s) => [s.name, 200]),
    );
    expect(set.refusals.map((r) => [r.refusal, r.status])).toEqual([
      ...CODES.map((code) => [code, 200]),
      ["malformed (422)", 422],
    ]);
    expect(set.ranked.map((r) => [r.ranked, r.status])).toEqual(
      RANKED.map((s) => [s.name, 200]),
    );
  });

  it.each(RANKED.map((s, i) => [s.name, s, i] as const))(
    "the ranked request %s is the one the helper sends in the JSON form",
    (_, ranked, i) => {
      expect(JSON.parse(JSON.stringify(sent(ranked, "json")))).toEqual(
        set.ranked[i]?.request,
      );
    },
  );

  it.each([
    ...set.answers.map((a) => [a.state, a] as const),
    ...set.ranked.map((a) => [a.ranked, a] as const),
  ] as const)(
    "the answer to %s is mapped: its rows, in the answer's order, and counts",
    async (_, answer) => {
      const { table, pager, onerror } = await answered(answer);
      expect(table.status).toBe("ready");
      expect(table.rows).toBe(answer.body.data);
      expect(pager?.total).toBe(answer.body.recordsFiltered);
      expect(pager?.unfilteredTotal).toBe(answer.body.recordsTotal);
      expect(onerror).not.toHaveBeenCalled();
    },
  );

  it.each(set.refusals.slice(0, 8).map((r) => [r.refusal, r] as const))(
    "the refusal %s is a failure carrying its code",
    async (code, refusal) => {
      const { table, onerror } = await answered(refusal);
      expect(table.status).toBe("failed");
      expect(onerror).toHaveBeenCalledOnce();
      expect(onerror.mock.calls[0]?.[0]).toMatchObject({
        message: "The answer reports an error.",
        code,
      });
    },
  );

  it("the 422 is a failure through the transport's rejection", async () => {
    const { table, onerror, rejection } = await answered(set.refusals[8]);
    expect(table.status).toBe("failed");
    expect(onerror).toHaveBeenCalledExactlyOnceWith(rejection);
  });
});

// The backend fixture sets of PRD-W11, one file per backend: the pinned DataTables client's first request in each
// state and the backend's answer, recorded by hand with test/recorders/record.ts. The helper must send what the client
// sent on every key the backend reads (`reads`, from the backend's source), and map each answer as it maps its own
// backend's: the rows and counts, or an error (a body that reports one, or a status other than 2xx) as a failure. Each
// set holds PRD-W11's states by these names, then the states its backend adds (`states`). The request is compared in
// the form the backend reads (`form`): the query string's pairs, or the JSON body's leaves by their dotted paths, each
// value with its JSON type; `reads` names the keys in that form's syntax.
const W11_STATES = [
  "first page",
  "a sort",
  "a column search",
  "a global search",
  "an error",
];
const BACKENDS = "../../../test/fixtures/backends/";
interface Exchange extends Reply {
  state: string;
  query: ConnectionQuery;
  request: string;
}
interface BackendSet {
  reads: string;
  form?: "json";
  states?: { state: string }[];
  limits?: Record<string, string>;
  columns: ConnectionColumn[];
  exchanges: Exchange[];
}

// The leaves of a JSON value by their dotted paths (`columns.0.search.value`), each with its JSON value
const leaves = (value: unknown, path = ""): [string, unknown][] =>
  typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([key, child]) =>
        leaves(child, path === "" ? key : `${path}.${key}`),
      )
    : [[path, value]];

// What the helper sends for `query` and what the client sent (`request`), as the backend's form has them
function sentPairs(
  { form, columns }: BackendSet,
  { query, request }: Exchange,
): { helper: [string, unknown][]; client: [string, unknown][] } {
  if (form === "json")
    return {
      helper: leaves(createConnectionRequest({ columns, form }, query)),
      client: leaves(JSON.parse(request)),
    };
  return {
    helper: [...createConnectionRequest({ columns }, query)],
    client: [...new URLSearchParams(request)],
  };
}
// A column search's regex flag set, in either form
const REGEX_FLAG = /^columns(\[\d+\]\[search\]\[regex\]|\.\d+\.search\.regex)$/;

// @spec("PRD-W11")
describe("PRD-W11", () => {
  const sets = readdirSync(
    fileURLToPath(new URL(BACKENDS, import.meta.url)),
  ).map(
    (file) =>
      [
        file,
        JSON.parse(bytes(BACKENDS + file).toString("utf8")) as BackendSet,
      ] as const,
  );
  // An error answer: a status other than 2xx, or a body that reports an error (an `error` that is set: a backend may
  // send `"error": null` with every answer, as the helper reads it)
  const failed = (e: Exchange) =>
    e.status < 200 || e.status >= 300 || Boolean(e.body.error);

  it("there is a set for each backend recorded so far", () => {
    expect(sets.map(([file]) => file)).toEqual([
      "drf.json",
      "spring.json",
      "ssp.json",
      "yajra.json",
    ]);
  });

  describe.each(sets)("%s", (_, set) => {
    const { reads, states = [], limits = {}, columns, exchanges } = set;
    it("holds PRD-W11's states, only the error state as an error answer", () => {
      expect(exchanges.map((e) => e.state)).toEqual([
        ...W11_STATES,
        ...states.map((s) => s.state),
      ]);
      expect(exchanges.filter(failed).map((e) => e.state)).toEqual([
        "an error",
      ]);
    });

    // A backend that reads a column search's regex flag is asked a regular expression (the categorical filter's
    // anchored alternation, CONN-10) and must answer it as one: some rows match, not all, where a text match finds
    // none; unless the set lists the state among the backend's limits
    it.runIf(
      new RegExp(reads).test(
        set.form === "json"
          ? "columns.0.search.regex"
          : "columns[0][search][regex]",
      ),
    )("answers a column search sent as a regular expression", () => {
      const regex = exchanges.filter((e) =>
        sentPairs(set, e).client.some(
          ([key, value]) => REGEX_FLAG.test(key) && String(value) === "true",
        ),
      );
      expect(regex).not.toEqual([]);
      const found = regex
        .filter((e) => !(e.state in limits))
        .map(({ state, body }) => ({
          state,
          some: (body.recordsFiltered ?? 0) > 0,
          notAll: (body.recordsFiltered ?? 0) < (body.recordsTotal ?? 0),
        }));
      expect(found.filter((a) => !a.some || !a.notAll)).toEqual([]);
    });

    it("lists limits only for states it holds", () => {
      const held = exchanges.map((e) => e.state);
      expect(Object.keys(limits).filter((s) => !held.includes(s))).toEqual([]);
    });

    it.each(exchanges.map((e) => [e.state, e] as const))(
      "the helper sends what the client sent in %s, on every key the backend reads",
      (_, exchange) => {
        const { helper, client } = sentPairs(set, exchange);
        const keys = [
          ...new Set([...helper, ...client].map(([key]) => key)),
        ].filter((key) => new RegExp(reads).test(key));
        // At least draw, start, length, the global search and each column's data, flags and search
        expect(keys.length).toBeGreaterThanOrEqual(4 + 4 * columns.length);
        const values = (pairs: [string, unknown][]) =>
          keys.map((key) => [
            key,
            pairs.filter(([k]) => k === key).map(([, v]) => v),
          ]);
        expect(values(helper)).toEqual(values(client));
      },
    );

    it.each(
      exchanges.filter((e) => !failed(e)).map((e) => [e.state, e] as const),
    )("the answer to %s is mapped: its rows and counts", async (_, e) => {
      const { table, pager, onerror } = await answered(e, columns);
      expect(table.status).toBe("ready");
      expect(table.rows).toBe(e.body.data);
      expect(pager?.total).toBe(e.body.recordsFiltered);
      expect(pager?.unfilteredTotal).toBe(e.body.recordsTotal);
      expect(onerror).not.toHaveBeenCalled();
    });

    it.each(exchanges.filter(failed).map((e) => [e.state, e] as const))(
      "the answer to %s is a failure",
      async (_, e) => {
        const { table, pager, onerror, rejection } = await answered(e, columns);
        expect(table.status).toBe("failed");
        // Nothing is read from the counts an error answer carries (a backend may send none, or null): the pager is
        // the one an error without counts leaves
        const bare = await answered(
          { status: 200, body: { error: "x" } },
          columns,
        );
        expect(pager).toEqual(bare.pager);
        // A body's error is the helper's failure; a status is the transport's rejection
        if (e.body.error)
          expect(onerror).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
              message: "The answer reports an error.",
            }),
          );
        else expect(onerror).toHaveBeenCalledExactlyOnceWith(rejection);
      },
    );
  });
});
