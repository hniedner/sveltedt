import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableColumnState,
  DataTableProps,
} from "./types.ts";

// Section 12's examples: Name, Code and Date, over one row. The separators' statements are real-browser ones for their
// Tab order, box and drawing (site/browser/columns-widths.spec.ts); these rows are the ones COL-21 and COL-22 give at
// the component layer: the separator's name and values, and what each key emits. COL-21's "no Narrower or Wider in the
// chooser" half comes with the chooser's buttons (COL-32), in a later issue.
interface Item {
  id: string;
  name: string;
  code: string;
  date: string;
}
type Id = "name" | "code" | "date";
const column = (id: Id, label: string): DataTableColumn<Item> => ({
  id,
  label,
  value: ({ row }) => row[id],
});
const columns = [
  column("name", "Name"),
  column("code", "Code"),
  column("date", "Date"),
];

// `DataTableColumnState` gains `widths` with this feature: until it does, the cast hands the table what the type will
// allow (an invalid entry included, which the statement says is no fault)
const stateOf = (widths: unknown, rest: object = {}): DataTableColumnState =>
  ({ hidden: [], ...rest, widths }) as DataTableColumnState;

function mount(props: Partial<DataTableProps<Item>> = {}) {
  const oncolumnstate = vi.fn<(next: DataTableColumnState) => void>();
  const view = render(DataTable<Item>, {
    rows: [{ id: "r1", name: "Alpha", code: "A-1", date: "2026-01-01" }],
    columns,
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    columnState: stateOf({ name: 200, code: 120, date: 120 }),
    oncolumnstate,
    ...props,
  });
  return { ...view, oncolumnstate };
}

const nameSeparator = () =>
  screen.getByRole("separator", { name: "Name width" });

// @spec("COL-21")
describe("COL-21", () => {
  it.each<[string, unknown, string]>([
    [
      "name 200, code 120, date 120",
      { name: 200, code: 120, date: 120 },
      "200",
    ],
    ["{}", {}, "150"],
    ["only code", { code: 120 }, "150"],
    ["name 30, below the minimum", { name: 30 }, "50"],
    ["name 'wide', not a number", { name: "wide", code: 120 }, "150"],
  ])("widths %s: Name's separator has aria-valuenow %s", (_, widths, now) => {
    mount({ columnState: stateOf(widths) });
    const separator = nameSeparator();
    expect(separator.getAttribute("aria-valuenow")).toBe(now);
    expect(separator.getAttribute("aria-orientation")).toBe("vertical");
    expect(separator.getAttribute("aria-valuemin")).toBe("50");
    expect(separator.getAttribute("aria-valuemax")).toBe("1000");
  });

  it("each shown column has a separator named by its label", () => {
    mount();
    expect(
      screen
        .getAllByRole("separator")
        .map((el) => el.getAttribute("aria-label") ?? el.textContent),
    ).toEqual(["Name width", "Code width", "Date width"]);
  });

  // Each "no separator" row is followed by the one change that makes the table resizable, so a table that never has
  // separators does not pass it
  it.each<
    [string, Partial<DataTableProps<Item>>, Partial<DataTableProps<Item>>]
  >([
    [
      "widths not given",
      { columnState: { hidden: [] } },
      { columnState: stateOf({}) },
    ],
    [
      "widths null",
      { columnState: stateOf(null) },
      { columnState: stateOf({}) },
    ],
    [
      "widths given, no oncolumnstate",
      { oncolumnstate: undefined },
      { oncolumnstate: vi.fn() },
    ],
  ])(
    "%s: no separator, until the table is resizable",
    async (_, props, fix) => {
      const view = mount(props);
      expect(screen.queryAllByRole("separator")).toHaveLength(0);
      await view.rerender(fix);
      expect(screen.getAllByRole("separator")).toHaveLength(3);
    },
  );
});

// Focus on "Name width", which a row that expects no call proves first, so it cannot pass because nothing took the key
function focusName() {
  const separator = nameSeparator();
  separator.focus();
  expect(
    document.activeElement,
    "could not check: Name width has no focus",
  ).toBe(separator);
  return separator;
}

// @spec("COL-22")
describe("COL-22", () => {
  // The state the statement passes on as given: another key and an invalid entry
  const given = (name: number | undefined) =>
    stateOf(name === undefined ? { code: "wide" } : { name, code: "wide" }, {
      x: 1,
    });

  it.each<[string, number | undefined, string, number]>([
    ["200, Right", 200, "ArrowRight", 210],
    ["200, Left", 200, "ArrowLeft", 190],
    ["55, Left", 55, "ArrowLeft", 50],
    ["200, Home", 200, "Home", 50],
    ["200, End", 200, "End", 1000],
    ["{} so 150, Right", undefined, "ArrowRight", 160],
  ])("%s: emits once, with the next width", async (_, name, key, next) => {
    const { oncolumnstate } = mount({ columnState: given(name) });
    await fireEvent.keyDown(focusName(), { key });
    expect(oncolumnstate).toHaveBeenCalledTimes(1);
    expect(oncolumnstate).toHaveBeenCalledWith({
      ...given(name),
      widths: { code: "wide", name: next },
    });
  });

  it.each<[string, number, string]>([
    ["50, Left", 50, "ArrowLeft"],
    ["1000, Right", 1000, "ArrowRight"],
  ])("%s: no call", async (_, name, key) => {
    const { oncolumnstate } = mount({ columnState: given(name) });
    await fireEvent.keyDown(focusName(), { key });
    expect(oncolumnstate).not.toHaveBeenCalled();
  });

  it("200, Up then Down: no call", async () => {
    const { oncolumnstate } = mount({ columnState: given(200) });
    const separator = focusName();
    await fireEvent.keyDown(separator, { key: "ArrowUp" });
    await fireEvent.keyDown(separator, { key: "ArrowDown" });
    expect(oncolumnstate).not.toHaveBeenCalled();
  });

  // fireEvent returns false when the default was prevented
  it.each([
    ["ArrowLeft", true],
    ["ArrowRight", true],
    ["Home", true],
    ["End", true],
    ["ArrowUp", false],
    ["ArrowDown", false],
  ])("%s: default prevented is %s", async (key, prevented) => {
    mount();
    expect(await fireEvent.keyDown(focusName(), { key })).toBe(!prevented);
  });

  it.each(["altKey", "ctrlKey", "metaKey"])(
    "ArrowLeft with %s held: no call, default not prevented",
    async (modifier) => {
      const { oncolumnstate } = mount();
      const result = await fireEvent.keyDown(focusName(), {
        key: "ArrowLeft",
        [modifier]: true,
      });
      expect(result).toBe(true);
      expect(oncolumnstate).not.toHaveBeenCalled();
    },
  );
});
