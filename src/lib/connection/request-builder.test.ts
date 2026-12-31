import { describe, expect, expectTypeOf, it, vi } from "vitest";
import {
  M,
  mount,
  mountJson,
  recorded,
} from "../../../test/connection-harness.ts";
import { createConnectionRequest, isQueryRefusal } from "./index.ts";
import {
  createLocalQuery,
  isQueryRefusal as isLocalRefusal,
} from "../local/query.ts";
import type {
  ConnectionColumn,
  ConnectionJsonOptions,
  ConnectionOptions,
  ConnectionParamsOptions,
  ConnectionQuery,
  ConnectionRequest,
} from "./index.ts";
import { useConsoleErrors } from "../../../test/console-spy.ts";
import { NULLS, UNCLEAR } from "../../../test/unclear-queries.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

const FORMS = ["bracketed", "dotted", "json"] as const;
const { columns: COLUMNS, states: STATES } = recorded();

// The pairs in the order sent and the form-encoded text, as the fixture records them
const asRecorded = (request: URLSearchParams) => ({
  pairs: [...request.entries()],
  body: request.toString(),
});

// @spec("CONN-44")
describe("CONN-44", () => {
  it.each(
    STATES.flatMap((s) => FORMS.map((form) => [s.name, form, s] as const)),
  )(
    "%s, %s: the request equals the one the fixture set records",
    (_, form, state) => {
      if (form === "json")
        expect(
          createConnectionRequest({ columns: COLUMNS, form }, state.query),
        ).toEqual(state.json);
      else
        expect(
          asRecorded(
            createConnectionRequest({ columns: COLUMNS, form }, state.query),
          ),
        ).toEqual(state[form]);
    },
  );

  // Every field but the required limit left to its default: not given, and given as undefined
  const DEFAULTED: [string, ConnectionQuery][] = [
    ["{ limit: 10 }", { limit: 10 }],
    [
      "{ limit: 10 } and every other field undefined",
      {
        limit: 10,
        offset: undefined,
        sort: undefined,
        filters: undefined,
        search: undefined,
      },
    ],
  ];
  it.each(
    DEFAULTED.flatMap(([row, query]) =>
      (["bracketed", "dotted"] as const).map(
        (form) => [row, form, query] as const,
      ),
    ),
  )(
    "M and %s, %s: equals the request a mounted probe sends",
    (_row, form, query) => {
      const probe = mount({ form, query });
      const [{ request }] = probe.send.mock.calls[0] ?? [];
      probe.unmount();
      expect(
        createConnectionRequest({ columns: M, form }, query).toString(),
      ).toBe(request.toString());
    },
  );
  it.each(DEFAULTED)(
    "M and %s, json: equals the request a mounted probe sends",
    (_row, query) => {
      const probe = mountJson({ query });
      const [{ request }] = probe.send.mock.calls[0] ?? [];
      probe.unmount();
      expect(
        createConnectionRequest({ columns: M, form: "json" }, query),
      ).toEqual(request);
    },
  );

  it("a whole options object builds the request of the query passed, and calls neither send nor onerror", () => {
    const send = vi.fn();
    const onerror = vi.fn();
    const options = {
      columns: M,
      send,
      onerror,
      query: { limit: 25, offset: 50, search: "other" },
    };
    const passed: ConnectionQuery = { limit: 10 };
    expect(createConnectionRequest(options, passed).toString()).toBe(
      createConnectionRequest({ columns: M }, passed).toString(),
    );
    expect(send).not.toHaveBeenCalled();
    expect(onerror).not.toHaveBeenCalled();
  });

  // The query is read once: what was checked is what is sent, also from a getter whose answer changes
  it("a sort entry whose id reads code once, then nothing, gives the request of a sort by code", () => {
    let reads = 0;
    const entry = {
      direction: "asc",
      get id() {
        reads += 1;
        return reads === 1 ? "code" : undefined;
      },
    };
    const options = { columns: M, form: "json" } as const;
    expect(
      createConnectionRequest(options, {
        limit: 10,
        sort: [entry as unknown as { id: string; direction: "asc" }],
      }),
    ).toEqual(
      createConnectionRequest(options, {
        limit: 10,
        sort: [{ id: "code", direction: "asc" }],
      }),
    );
  });

  it("each call returns a new object", () => {
    const options = { columns: M, form: "json" } as const;
    expect(createConnectionRequest(options, { limit: 10 })).not.toBe(
      createConnectionRequest(options, { limit: 10 }),
    );
  });
});

// The type rows of CONN-44, checked by the repository's type check (`svelte-check`), not by Vitest; the instantiation
// expression runs nothing. The suppressions gate bans an expected-error directive, so the refused `form` is stated
// with `not.toExtend` on the parameter instead.
type Options = Parameters<typeof createConnectionRequest>[0];
type Built<O extends Options> = ReturnType<typeof createConnectionRequest<O>>;
type Columns = { readonly columns: readonly ConnectionColumn[] };
expectTypeOf<
  Built<Columns & { form: "json" }>
>().toEqualTypeOf<ConnectionRequest>();
expectTypeOf<Built<ConnectionJsonOptions>>().toEqualTypeOf<ConnectionRequest>();
expectTypeOf<Built<Columns>>().toEqualTypeOf<URLSearchParams>();
expectTypeOf<
  Built<Columns & { form: "bracketed" }>
>().toEqualTypeOf<URLSearchParams>();
expectTypeOf<
  Built<Columns & { form: "dotted" }>
>().toEqualTypeOf<URLSearchParams>();
expectTypeOf<Built<ConnectionParamsOptions>>().toEqualTypeOf<URLSearchParams>();
expectTypeOf<Built<ConnectionOptions>>().toEqualTypeOf<
  ConnectionRequest | URLSearchParams
>();
expectTypeOf<Columns & { form: "jsn" }>().not.toExtend<Options>();
// A `form` that is not one literal may be the JSON form: the union, never only URLSearchParams
expectTypeOf<
  Built<Columns & { form: "bracketed" | "dotted" | "json" }>
>().toEqualTypeOf<ConnectionRequest | URLSearchParams>();
expectTypeOf<Built<Columns & { form?: "json" }>>().toEqualTypeOf<
  ConnectionRequest | URLSearchParams
>();

// The map M without entry 1's `id` (the code column), and a sort entry without an id (CONN-16, CONN-29)
const MNoCode = M.map((c, i) => (i === 1 ? { data: c.data, name: c.name } : c));
const noId = [
  { direction: "asc" },
] as unknown as Required<ConnectionQuery>["sort"];

// @spec("CONN-45")
describe("CONN-45", () => {
  const rows: [string, ConnectionQuery, string | undefined][] = [
    [
      "sort [code asc]",
      { limit: 10, sort: [{ id: "code", direction: "asc" }] },
      "code",
    ],
    [
      "filters { code: text B }",
      { limit: 10, filters: { code: { kind: "text", text: "B" } } },
      "code",
    ],
    ["a sort entry without an id", { limit: 10, sort: noId }, undefined],
  ];
  // CONN-54: a query that breaks its type is refused the same way, before any request is built
  const misfits: [string, unknown, string][] = [
    [
      "a direction other than asc and desc",
      { limit: 10, sort: [{ id: "name", direction: "asc,(select 1)" }] },
      "sort",
    ],
    [
      "a search that is an object",
      { limit: 10, search: { $ne: "" } },
      "search",
    ],
    ...UNCLEAR,
    ["null", null, "object"],
    ["a list", [], "object"],
  ];
  it.each(
    misfits.flatMap((row) => FORMS.map((form) => [form, ...row] as const)),
  )(
    "%s, %s: throws the refusal of a query that breaks its type, naming the field (CONN-54)",
    (form, _, query, named) => {
      const build = () =>
        createConnectionRequest({ columns: M, form }, query as ConnectionQuery);
      expect(build).toThrow(Error);
      expect(build).toThrow(named);
    },
  );
  it.each(NULLS)("builds from a query with %s as without it", (_row, query) => {
    const built = (given: unknown) =>
      String(createConnectionRequest({ columns: M }, given as ConnectionQuery));
    expect(built(query)).toBe(built({ limit: 10 }));
  });
  // Every row, the misfits included: a query that is no object gives the same message (CONN-45, CONN-54)
  it.each(
    [...rows, ...misfits].flatMap((row) =>
      FORMS.map((form) => [form, ...row] as const),
    ),
  )(
    "%s, %s: throws the message onerror gets from a probe mounted with the same map and query",
    (form, _, query, named) => {
      // Cast: a misfit's query breaks the type on purpose
      const given = query as ConnectionQuery;
      const probe = mount({ columns: MNoCode, query: given });
      expect(probe.onerror).toHaveBeenCalledTimes(1);
      const [error] = probe.onerror.mock.calls[0] ?? [];
      probe.unmount();
      const build = () =>
        createConnectionRequest({ columns: MNoCode, form }, given);
      expect(build).toThrow(Error);
      // The same message, not one that holds it: toThrow with a text checks only that it is contained
      let thrown: unknown;
      try {
        build();
      } catch (caught) {
        thrown = caught;
      }
      expect((thrown as Error).message).toBe((error as Error).message);
      if (named !== undefined) expect(build).toThrow(named);
    },
  );
});

// @spec("CONN-58")
describe("CONN-58", () => {
  // The ids of the spec's table, the same as LOCAL-63's: the id, what the message names, the raw text it must not hold
  const ids: [string, string, string, string][] = [
    ["64 x", "x".repeat(64), JSON.stringify("x".repeat(64)), "an id of"],
    ["65 x", "x".repeat(65), "an id of 65 characters", "x".repeat(65)],
    [
      "33 astral",
      "\u{1F600}".repeat(33),
      "an id of 66 characters",
      "\u{1F600}",
    ],
    ["U+2028", "a\u2028b", '"a\\u2028b"', "\u2028"],
    ["U+2029", "a\u2029b", '"a\\u2029b"', "\u2029"],
    ["U+202E", "\u202Eevil", '"\\u202eevil"', "\u202E"],
    ["U+0085", "x\u0085y", '"x\\u0085y"', "\u0085"],
    ["U+FEFF", "\uFEFFid", '"\\ufeffid"', "\uFEFF"],
    ["U+E0001", "\u{E0001}t", '"\\udb40\\udc01t"', "\u{E0001}"],
    ["quote and backslash", 'q"\\', '"q\\"\\\\"', '"q"\\"'],
  ];
  const messageOf = (query: ConnectionQuery, form: (typeof FORMS)[number]) => {
    let thrown: unknown;
    try {
      createConnectionRequest({ columns: M, form }, query);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    return (thrown as Error).message;
  };

  it.each(ids.flatMap((row) => FORMS.map((form) => [form, ...row] as const)))(
    "%s, %s: a sort entry's id no map entry serves is named by the one rule",
    (form, _, id, named, raw) => {
      const message = messageOf(
        { limit: 10, sort: [{ id, direction: "asc" }] },
        form,
      );
      expect(message).toContain(named);
      expect(message).not.toContain(raw);
    },
  );

  it.each(FORMS)(
    "%s: a filter's id no map entry serves is named by the one rule",
    (form) => {
      const message = messageOf(
        { limit: 10, filters: { "a\u2028b": { kind: "text", text: "B" } } },
        form,
      );
      expect(message).toContain('"a\\u2028b"');
      expect(message).not.toContain("\u2028");
    },
  );

  it("onsort with an id no entry serves calls onerror once with the id named by the one rule", () => {
    const probe = mount();
    probe.connection.table.onsort([{ id: "\uFEFFid", direction: "asc" }]);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    const [error] = probe.onerror.mock.calls[0] ?? [];
    probe.unmount();
    const message = (error as Error).message;
    expect(message).toContain('"\\ufeffid"');
    expect(message).not.toContain("\uFEFF");
  });
});

// @spec("CONN-59")
describe("CONN-59", () => {
  const thrownBy = (query: unknown): Error => {
    let thrown: unknown;
    try {
      createConnectionRequest({ columns: MNoCode }, query as ConnectionQuery);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    return thrown as Error;
  };
  // CONN-45's table (against the map without code) and CONN-54's misfits
  const refused: [string, unknown][] = [
    [
      "sort [code asc]",
      { limit: 10, sort: [{ id: "code", direction: "asc" }] },
    ],
    [
      "filters { code: text B }",
      { limit: 10, filters: { code: { kind: "text", text: "B" } } },
    ],
    ["a sort entry without an id", { limit: 10, sort: noId }],
    [
      "a direction other than asc and desc",
      { limit: 10, sort: [{ id: "name", direction: "asc,(select 1)" }] },
    ],
    ["a search that is an object", { limit: 10, search: { $ne: "" } }],
    ["null", null],
  ];
  it.each(refused)(
    "%s: the refusal has the name QueryRefusal, which both guards accept",
    (_row, query) => {
      const error = thrownBy(query);
      expect(error.name).toBe("QueryRefusal");
      expect(String(error).startsWith("QueryRefusal: ")).toBe(true);
      expect(error.stack?.split("\n")[0]).toMatch(/^QueryRefusal: /);
      expect(Object.keys(error)).toEqual([]);
      expect(JSON.stringify(error)).toBe("{}");
      expect(isQueryRefusal(error)).toBe(true);
      expect(isLocalRefusal(error)).toBe(true);
    },
  );

  it("lets a refusal's name be assigned and deleted, as a plain Error's: deleted, it reads Error", () => {
    const error = thrownBy(null);
    error.name = "Other";
    expect(error.name).toBe("Other");
    expect(Reflect.deleteProperty(error, "name")).toBe(true);
    expect(error.name).toBe("Error");
  });

  // LOCAL-64's list: both copies of the guard must decide alike
  it.each([
    ["null", null, false],
    ["undefined", undefined, false],
    ["the text 'QueryRefusal'", "QueryRefusal", false],
    ["new Error('x')", new Error("x"), false],
    ["{}", {}, false],
    [
      "{ name: 'QueryRefusal' }, with no message",
      { name: "QueryRefusal" },
      false,
    ],
    [
      "a function named QueryRefusal, with a message",
      Object.assign(function QueryRefusal() {}, { message: "m" }),
      false,
    ],
    [
      "{ name: 'QueryRefusal', message: 'm' }",
      { name: "QueryRefusal", message: "m" },
      true,
    ],
    [
      "{ name: 'QueryRefusal', message: 5 }",
      { name: "QueryRefusal", message: 5 },
      false,
    ],
    [
      "an object inheriting both",
      Object.create({ name: "QueryRefusal", message: "m" }),
      true,
    ],
    [
      "another name, with a message that throws when read",
      {
        name: "x",
        get message(): string {
          throw new Error("read");
        },
      },
      false,
    ],
  ])("isQueryRefusal(%s), as the query module's", (_label, value, expected) => {
    expect(isQueryRefusal(value)).toBe(expected);
    expect(isLocalRefusal(value)).toBe(expected);
  });

  it("isQueryRefusal accepts what the local query function throws", () => {
    const run = createLocalQuery<{ id: string }>({
      rows: [],
      columns: { id: {} },
      locale: "en",
    });
    let thrown: unknown;
    try {
      run({ limit: 0 });
    } catch (error) {
      thrown = error;
    }
    expect(isQueryRefusal(thrown)).toBe(true);
  });

  it("onsort with an id the map lacks gives onerror a QueryRefusal", () => {
    const probe = mount({ columns: MNoCode });
    probe.connection.table.onsort([{ id: "code", direction: "asc" }]);
    expect(probe.onerror).toHaveBeenCalledTimes(1);
    const [error] = probe.onerror.mock.calls[0] ?? [];
    probe.unmount();
    expect((error as Error).name).toBe("QueryRefusal");
  });
});

describe("a query that a link can hold", () => {
  it.each(["  ", "\t", "\u00a0", "\u3000", "\u2003 "])(
    "a search and a text filter of white space alone (%j) ask for nothing, as the table shows none",
    (blank) => {
      const columns = [{ data: "a", id: "a" }];
      const request = (search: string, text: string) =>
        createConnectionRequest(
          { columns, form: "json" },
          { limit: 10, search, filters: { a: { kind: "text", text } } },
        );
      expect(request(blank, blank)).toEqual(request("", ""));
      expect(request(` a${blank}`, " b").search.value).toBe(` a${blank}`);
    },
  );

  it.each(FORMS)(
    "a sort that names a column more than once is refused, however often: %s",
    (form) => {
      const columns = [
        { data: "a", id: "a" },
        { data: "b", id: "b" },
      ];
      const twice = (count: number) => () =>
        createConnectionRequest(
          { columns, form },
          {
            limit: 10,
            sort: [
              { id: "b", direction: "asc" },
              ...Array.from({ length: count }, () => ({
                id: "a",
                direction: "asc" as const,
              })),
            ],
          },
        );
      expect(twice(1)).not.toThrow();
      const from = performance.now();
      for (const count of [2, 100_000])
        expect(twice(count)).toThrow(
          'The sort names the column id "a" more than once.',
        );
      expect(performance.now() - from).toBeLessThan(1_000);
    },
  );
});

// Each column's filter is found by one search of the map; a search of the map for each filter in each column took
// 22,000 reads for 50 columns
it("reads the column ids at most once for each pair of a column and a filter", () => {
  const reads = (count: number): number => {
    let read = 0;
    const columns = Array.from({ length: count }, (_, i) => ({
      data: `c${i}`,
      get id() {
        read++;
        return `c${i}`;
      },
    }));
    const filters = Object.fromEntries(
      columns.map((_, i) => [
        `c${i}`,
        { kind: "text" as const, text: `t${i}` },
      ]),
    );
    const request = createConnectionRequest(
      { columns, form: "json" },
      { limit: 1, filters },
    );
    expect(request.columns.map(({ search }) => search.value)).toEqual(
      columns.map((_, i) => `t${i}`),
    );
    return read;
  };
  expect(reads(50)).toBeLessThanOrEqual(2 * 50 * 50);
});
