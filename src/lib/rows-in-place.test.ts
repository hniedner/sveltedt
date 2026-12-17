import { flushSync } from "svelte";
import { render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import StateTable from "../../test/StateTable.svelte";

// @spec("ROWS-10")
// The application's own $state list, changed in place (push, unshift, splice): its rows stay one array, and the table
// draws every row of it. Fake timers: rows past the first 100 of a change come in parts (ROWS-03)
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

interface Item {
  id: string;
  name: string;
}
const item = (id: string): Item => ({ id, name: `n-${id}` });
const make = (prefix: string, count: number): Item[] =>
  Array.from({ length: count }, (_, i) => item(`${prefix}${i + 1}`));

// The table over `rows`, which the page holds in its own $state; `own()` is that list
interface Own {
  rows: Item[];
  expanded: (string | number)[];
}
function mount(rows: Item[]) {
  let own: Own = { rows, expanded: [] };
  const view = render(StateTable<Item>, {
    rows,
    columns: [
      {
        id: "name",
        label: "Name",
        value: ({ row }: { row: Item }) => row.name,
      },
    ],
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Items",
    regionLabel: "Items table",
    detailName: ({ row }: { row: Item }) => `Details for ${row.name}`,
    expanded: [],
    onexpand: () => undefined,
    onstate: (state: Own) => {
      own = state;
    },
  });
  const drawn = (): string[] =>
    [...view.container.querySelectorAll("tbody td")]
      .map((td) => td.textContent.trim())
      .filter((text) => text.startsWith("n-"));
  return { own: () => own, drawn, view };
}
const names = (rows: Item[]): string[] => rows.map((row) => row.name);

describe("ROWS-10, rows changed in place", () => {
  it("draws a row pushed onto the list", () => {
    const { own, drawn } = mount(make("r", 3));
    own().rows.push(item("new"));
    flushSync();
    expect(drawn()).toEqual(names(own().rows));
  });

  it("draws a row put at the front of the list", () => {
    const { own, drawn } = mount(make("r", 3));
    own().rows.unshift(item("new"));
    flushSync();
    expect(drawn()).toEqual(names(own().rows));
  });

  it("draws the rows pushed onto a list that was empty", () => {
    const { own, drawn } = mount([]);
    own().rows.push(item("a"), item("b"));
    flushSync();
    expect(drawn()).toEqual(["n-a", "n-b"]);
  });

  it("draws the five rows that replace a page of two in place", () => {
    const { own, drawn } = mount(make("p", 2));
    own().rows.splice(0, 2, ...make("q", 5));
    flushSync();
    expect(drawn()).toEqual(names(own().rows));
  });

  it("brings 300 rows pushed in place in parts, the first 100 at once, as a new list's", async () => {
    const { own, drawn } = mount(make("r", 3));
    own().rows.push(...make("m", 300));
    flushSync();
    expect(drawn()).toHaveLength(103);
    await vi.runAllTimersAsync();
    expect(drawn()).toEqual(names(own().rows));
  });

  it("brings a row pushed while the parts of 300 come, so all 304 are drawn at the end", async () => {
    const { own, drawn } = mount(make("r", 3));
    own().rows.push(...make("m", 300));
    flushSync();
    own().rows.push(item("late"));
    flushSync();
    await vi.runAllTimersAsync();
    expect(drawn()).toEqual(names(own().rows));
  });

  it("keeps the rows drawn before as the same elements when a row is put at the front", () => {
    const { own, view } = mount(make("r", 3));
    const before = [...view.container.querySelectorAll("tbody tr")];
    own().rows.unshift(item("new"));
    flushSync();
    const after = [...view.container.querySelectorAll("tbody tr")];
    expect(after).toHaveLength(4);
    expect(after.slice(1)).toEqual(before);
  });
});
