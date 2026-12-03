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
