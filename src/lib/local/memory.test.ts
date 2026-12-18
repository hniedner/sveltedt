// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { setFlagsFromString, queryObjects } from "node:v8";
import { runInNewContext } from "node:vm";
import { createLocalQuery } from "./query.ts";
import type { DataTableQuery } from "../types.ts";

// LOCAL-51: between queries the local query function keeps its lists as Int32Arrays and
// nothing else in array buffers: the ranks of each column sorted so far, the order and, while a non-empty filter or
// search applies (even one every row passes), the positions of those that pass. Counted after a full collection in
// Node's V8, over the steps of LOCAL-49's sequence (memory.spec.ts): the live Int32Arrays and the bytes of array
// buffers.
setFlagsFromString("--expose-gc");
const gc = runInNewContext("gc") as () => void;

const N = 10_000;
const DEPARTMENTS = [
  "Engineering",
  "Finance",
  "Legal",
  "Marketing",
  "Research",
  "Sales",
  "Support",
];
const STATUSES = ["active", "on leave", "left"];
// Rows whose sort keys differ in kind (text, number, date text) and two categorical columns
const rows = Array.from({ length: N }, (_, i) => ({
  name: `Person ${String((i * 7919) % N)}`,
  salary: (i * 104_729) % 200_000,
  start: `20${String(10 + (i % 15))}-0${String(1 + (i % 9))}-1${String(i % 10)}`,
  department: DEPARTMENTS[i % DEPARTMENTS.length],
  status: STATUSES[(i * 31) % STATUSES.length],
}));
type Sort = NonNullable<DataTableQuery["sort"]>;
const by = (...ids: string[]): Sort =>
  ids.map((entry) => {
    const [id, direction = "asc"] = entry.split(" ");
    return { id, direction: direction as "asc" | "desc" };
  });
const pick = (id: string, selected: string[]) => ({
  [id]: { kind: "categorical" as const, selected },
});
const THREE = by("name", "salary", "start");
const BOTH = {
  ...pick("department", DEPARTMENTS.slice(0, 4)),
  ...pick("status", STATUSES.slice(0, 2)),
};
const CYCLE = [
  {
    sort: by("salary desc"),
    filters: pick("department", DEPARTMENTS.slice(4)),
  },
  // The sort alone changes: the kept positions are put in the new order (LOCAL-31)
  {
    sort: by("start", "name"),
    filters: pick("department", DEPARTMENTS.slice(4)),
  },
  { sort: by("name desc"), filters: BOTH },
];
const STEPS = [
  { sort: by("name"), filters: {}, sorted: 1 },
  { sort: by("name", "salary"), filters: {}, sorted: 2 },
  { sort: THREE, filters: {}, sorted: 3 },
  {
    sort: THREE,
    filters: pick("department", DEPARTMENTS.slice(0, 4)),
    sorted: 3,
  },
  { sort: THREE, filters: BOTH, sorted: 3 },
  ...Array.from({ length: 4 }, () =>
    CYCLE.map((state) => ({ ...state, sorted: 3 })),
  ).flat(),
];

// The live Int32Arrays and the bytes of array buffers, after a full collection, read at once: no turn of the event
// loop first, so a buffer kept past its query is counted. One such was the 10,000-byte mask of the kept positions,
// at times still alive under load while they were reordered with order.filter (#728, #737)
const held = (): { lists: number; bytes: number } => {
  gc();
  return {
    lists: queryObjects(Int32Array, { format: "count" }),
    bytes: process.memoryUsage().arrayBuffers,
  };
};

// The test counts memory, not time: 17 queries over N rows and 18 full collections take about 1 s alone but
// passed at 4.1 and 4.5 s in CI's full parallel run, and failed once at Vitest's default 5 s (#724). The limit, for
// this file only, is no time check: PRD-P2's time budgets are measured in the browser.
vi.setConfig({ testTimeout: 30_000 });

// @spec("LOCAL-51")
describe("LOCAL-51, the kept lists are Int32Arrays, one per sorted column, the order and the positions", () => {
  it("after each step of LOCAL-49's sequence, the counts and bytes are those of its Int32Arrays alone", () => {
    const before = held();
    const query = createLocalQuery({
      rows,
      locale: "en",
      columns: { name: {}, salary: {}, start: {}, department: {}, status: {} },
    });
    for (const { sort, filters, sorted } of STEPS) {
      const { total } = query({ sort, filters, limit: 1000 });
      const now = held();
      // Positions of their own while a non-empty filter or search applies, which every filtered step does; otherwise
      // they are the order itself
      const filtered = Object.keys(filters).length > 0;
      if (filtered) expect(total).toBeGreaterThan(0);
      expect(total < N).toBe(filtered);
      const positions = filtered ? 1 : 0;
      expect({
        lists: now.lists - before.lists,
        bytes: now.bytes - before.bytes,
      }).toEqual({
        lists: sorted + 1 + positions,
        bytes: 4 * (N * (sorted + 1) + positions * total),
      });
    }
  });
});
