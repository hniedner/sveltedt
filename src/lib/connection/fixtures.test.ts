import { render } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../../test/console-spy.ts";
import Probe from "../../../test/ConnectionProbe.svelte";
import type {
  ConnectionColumn,
  ConnectionOptions,
  ConnectionQuery,
} from "./index.ts";

// The fixture set of CONN-37: datatables-backend's gate reads this file at a pinned commit. Rewrite it with
// `pnpm test src/lib/connection/fixtures.test.ts -u` and review the diff.
const FIXTURE = "../../../test/fixtures/connection-requests.json";

// The map M of spec/connection.md, and a fourth entry without name or id whose booleans are false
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

// One state of CONN-37's example table: Q0 of spec/connection.md with the given parts replaced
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

// The request `send` receives on mount for `query` in `form`; the probe's table must accept the state
function sent(
  query: ConnectionQuery,
  form: "bracketed" | "dotted" | "json",
): unknown {
  const send = vi.fn(() => new Promise<never>(() => {}));
  render(Probe, {
    options: {
      form,
      send,
      onerror: vi.fn(),
      columns: COLUMNS,
      query,
    } as ConnectionOptions,
    onconnect: () => {},
  });
  expect(errors()).toEqual([]);
  expect(send).toHaveBeenCalledTimes(1);
  return (send.mock.calls[0] as unknown as [{ request: unknown }])[0].request;
}

// The pairs in the order sent and the form-encoded text, as `URLSearchParams.toString()` writes it
const params = (request: unknown) => {
  const p = request as URLSearchParams;
  return { pairs: [...p.entries()], body: p.toString() };
};

// @spec("CONN-37")
describe("CONN-37", () => {
  it("the requests sent on mount equal the checked-in fixture set", async () => {
    const set = {
      statement: "CONN-37",
      columns: COLUMNS,
      states: STATES.map(({ name, query }) => ({
        name,
        query,
        bracketed: params(sent(query, "bracketed")),
        dotted: params(sent(query, "dotted")),
        json: sent(query, "json"),
      })),
    };
    await expect(`${JSON.stringify(set, null, 2)}\n`).toMatchFileSnapshot(
      FIXTURE,
    );
  });
});
