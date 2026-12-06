import { render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DetailTable from "../../test/DetailTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

// Section 15's examples: r1 Beta and r2 alpha, in that order; buttons named "Details for " and the row's name, a
// `detail` snippet, `onexpand` passed. Name, Code and Date are the three given columns
interface Item {
  id: string;
  name: string;
  code: string;
  date: string;
}
const r1: Item = { id: "r1", name: "Beta", code: "B-2", date: "2026-01-02" };
const r2: Item = { id: "r2", name: "alpha", code: "A-1", date: "2026-01-01" };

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
const getRowId = ({ row }: { row: Item }): string | number => row.id;
const detailName = ({ row }: { row: Item }): string =>
  "Details for " + row.name;

type Props = Partial<DataTableProps<Item>>;
// The table with child rows (the fixture's `detail` snippet), none open, and a spy for `onexpand`
function mount(props: Props = {}) {
  const onexpand = vi.fn<(next: (string | number)[]) => void>();
  const view = render(DetailTable<Item>, {
    rows: [r1, r2],
    columns,
    getRowId,
    caption: "Orders",
    regionLabel: "Orders table",
    detailName,
    expanded: [],
    onexpand,
    ...props,
  });
  return { ...view, onexpand };
}

// Invalid input in tests the types do not allow
const cast = (value: unknown): never => value as never;
const errors = useConsoleErrors();
const FIXED = "This table cannot be shown.";
const LINE = "SvelteDT: detailInvalid: The row details are not valid.";
// A `detailName` that misbehaves for one row only
const forRow =
  (id: string, bad: () => unknown) =>
  ({ row }: { row: Item }): unknown =>
    row.id === id ? bad() : detailName({ row });
const fail = (): never => {
  throw new Error("token-9");
};

// @spec("CHILD-09")
describe("CHILD-09", () => {
  it.each<[string, Props]>([
    ["detail 5", { detail: cast(5) }],
    ["detail a text", { detail: cast("x") }],
    ["detail an object", { detail: cast({}) }],
    ["detailName left out", { detailName: undefined }],
    ["onexpand left out", { onexpand: undefined }],
    ["detailName not a function", { detailName: cast("Details") }],
    ["onexpand not a function", { onexpand: cast("x") }],
    ["expanded a text", { expanded: cast("r1") }],
    ["expanded 5", { expanded: cast(5) }],
    ["expanded an object", { expanded: cast({ r1: true }) }],
    ["expanded holding the row r1", { expanded: cast([r1]) }],
    ["expanded holding null", { expanded: cast(["r2", null]) }],
    ["expanded holding NaN", { expanded: cast([Number.NaN]) }],
    ["expanded holding Infinity", { expanded: cast([Infinity]) }],
    ["expanded holding true", { expanded: cast([true]) }],
    [
      "detailName returning an empty text for r1",
      { detailName: cast(forRow("r1", () => "")) },
    ],
    [
      "detailName returning a blank text for r1",
      { detailName: cast(forRow("r1", () => "  ")) },
    ],
    [
      "detailName returning a number for r1",
      { detailName: cast(forRow("r1", () => 5)) },
    ],
    [
      "detailName returning null for r1",
      { detailName: cast(forRow("r1", () => null)) },
    ],
    [
      "detailName returning an object for r1",
      { detailName: cast(forRow("r1", () => ({}))) },
    ],
    [
      "detailName returning an empty text for r2, the second row",
      { detailName: cast(forRow("r2", () => "")) },
    ],
    ["detailName throwing for r1", { detailName: cast(forRow("r1", fail)) }],
    [
      "detailName throwing for r1, status 'stopped' (the rows given are read in every state, as their ids)",
      { status: "stopped", detailName: cast(forRow("r1", fail)) },
    ],
  ])(
    "%s shows only the fixed alert, no table, and logs the code",
    (_, props) => {
      const { container } = mount(props);
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual([FIXED]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()).toEqual([LINE]);
    },
  );

  it("holds no value from a thrown error in the alert or the line", () => {
    const { container } = mount({ detailName: cast(forRow("r1", fail)) });
    expect(container.textContent).not.toContain("token-9");
    expect(errors().join(" ")).not.toContain("token-9");
  });

  // With several faults at once the faults of RND-05, SORT-15, FILT-32, COL-25 and SEL-10 come first
  it.each<[string, Props, string]>([
    [
      "an empty caption",
      { caption: "" },
      "SvelteDT: captionEmpty: Table caption must not be empty.",
    ],
    [
      "a sort that names an unknown column",
      {
        columns: [{ ...columns[0], sortable: ["asc"] }, columns[1], columns[2]],
        onsort: () => {},
        sort: [{ id: "gone", direction: "asc" }],
      },
      "SvelteDT: sortColumnUnknown: The sort names an unknown column.",
    ],
    [
      "a column filter with no kind",
      {
        columns: [{ ...columns[0], filter: cast({}) }, columns[1], columns[2]],
        onfilters: () => {},
      },
      "SvelteDT: filterInvalid: A column filter is not valid.",
    ],
    [
      "a column state that is a text",
      { columnState: cast("x") },
      "SvelteDT: columnStateInvalid: The column state is not valid.",
    ],
    [
      "a selection of 5",
      { selection: cast(5) },
      "SvelteDT: selectionInvalid: The row selection is not valid.",
    ],
  ])("with %s, the line names the first fault", (_, props, line) => {
    mount({ ...props, detail: cast(5) });
    expect(errors()).toEqual([line]);
  });

  // "Reset table" stays beside the alert: a child-row fault comes after RND-05's checks of the columns (FILT-30)
  it("keeps Reset table", () => {
    mount({
      detail: cast(5),
      columns: [{ ...columns[0], sortable: ["asc", "desc"] }, columns[1]],
      onsort: () => {},
      onreset: () => {},
    });
    expect(screen.getByRole("alert").textContent).toBe(FIXED);
    expect(screen.getByRole("button", { name: "Reset table" })).toBeTruthy();
    expect(errors()).toEqual([LINE]);
  });

  // Not faults: no `detail` (null or undefined), whatever detailName and onexpand are or say; ids in `expanded` on no
  // row of the page; `expanded` null
  it.each<[string, Props]>([
    [
      "detail undefined, with neither callback",
      { detail: undefined, detailName: undefined, onexpand: undefined },
    ],
    [
      "detail null, with neither callback",
      { detail: cast(null), detailName: undefined, onexpand: undefined },
    ],
    [
      "no detail, a detailName returning an empty text",
      { detail: undefined, detailName: cast(() => "") },
    ],
    [
      "no detail, a detailName that throws",
      { detail: undefined, detailName: cast(fail) },
    ],
    ["expanded naming r9, which is on no row", { expanded: ["r9"] }],
    [
      "expanded holding the number 7 and the text 'r1'",
      { expanded: [7, "r1"] },
    ],
    ["expanded null", { expanded: cast(null) }],
    ["expanded undefined", { expanded: undefined }],
    [
      "no detail, a detailName that is not a function",
      { detail: undefined, detailName: cast("Details") },
    ],
  ])("%s: the table and no line", (_, props) => {
    mount(props);
    expect(screen.getByRole("table")).toBeTruthy();
    expect(errors()).toEqual([]);
  });
});

// The whole order, one row per neighbouring pair of groups: each row gives a fault of a group and one of the group
// after it, and the line names the first. The groups are tried one after the other, so the pairs fix the order; each
// group's fault is first shown to be a fault on its own, so no pair holds because its second fault is none
// @spec("THEME-55")
describe("THEME-55", () => {
  const sortable = { ...columns[0], sortable: ["asc"] } as const;
  const filtered = { ...columns[1], filter: cast({}) };
  const groups: [string, Props, string][] = [
    [
      "RND-05",
      { caption: "" },
      "SvelteDT: captionEmpty: Table caption must not be empty.",
    ],
    [
      "SORT-15",
      {
        columns: [sortable, columns[2]],
        onsort: () => {},
        sort: [{ id: "gone", direction: "asc" }],
      },
      "SvelteDT: sortColumnUnknown: The sort names an unknown column.",
    ],
    [
      "FILT-32",
      { columns: [filtered], onfilters: () => {} },
      "SvelteDT: filterInvalid: A column filter is not valid.",
    ],
    [
      "COL-25",
      { columnState: cast("x") },
      "SvelteDT: columnStateInvalid: The column state is not valid.",
    ],
    [
      "SEL-10",
      { selection: cast(5) },
      "SvelteDT: selectionInvalid: The row selection is not valid.",
    ],
    ["CHILD-09", { detail: cast(5) }, LINE],
    [
      "classInvalid",
      { rowClass: cast(5) },
      "SvelteDT: classInvalid: A class setting is not valid.",
    ],
    [
      "alignInvalid",
      { columns: [{ ...columns[0], align: cast("left") }, columns[2]] },
      "SvelteDT: alignInvalid: A column alignment is not valid.",
    ],
    [
      "variantInvalid",
      { striped: cast("yes") },
      "SvelteDT: variantInvalid: A table variant setting is not valid.",
    ],
  ];
  // Two groups' props at once; both may give columns, which are then joined
  const both = (first: Props, second: Props): Props => ({
    ...first,
    ...second,
    ...(first.columns &&
      second.columns && { columns: [...first.columns, ...second.columns] }),
  });

  it.each(groups)("%s's fault alone is named", (_, props, line) => {
    mount(props);
    expect(errors()).toEqual([line]);
  });

  it.each(
    groups
      .slice(0, -1)
      .map(
        ([name, first, line], at) =>
          [name, groups[at + 1][0], first, line, groups[at + 1][1]] as const,
      ),
  )("%s's before %s's", (_, _next, first, line, second) => {
    mount(both(first, second));
    expect(errors()).toEqual([line]);
  });
});
