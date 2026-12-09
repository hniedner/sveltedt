import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

// Section 14's examples at the component layer: r1 Beta and r2 alpha, the columns Name, Code and Date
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

type Props = Partial<DataTableProps<Item>>;
// A value the types do not allow: a cast, so the run, not the compiler, is the proof
const cast = (value: unknown): never => value as never;

function mount(props: Props = {}) {
  return render(DataTable<Item>, {
    rows: [r1, r2],
    columns,
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    ...props,
  });
}

const errors = useConsoleErrors();
const LINE =
  "SvelteDT: stickyTopInvalid: The sticky top offset is not a valid number.";

// @spec("STK-11")
describe("STK-11", () => {
  describe.each([
    ["stickyHeader left out", {}],
    ["stickyHeader on", { stickyHeader: true }],
  ] as const)("%s", (_, sticky) => {
    it.each([
      ["-1", -1],
      ["NaN", Number.NaN],
      ["Infinity", Infinity],
    ])(
      "stickyTop %s shows only the fixed alert, no table, and logs the code",
      (_, stickyTop) => {
        const { container } = mount({ ...sticky, stickyTop });
        expect(
          screen.getAllByRole("alert").map((alert) => alert.textContent),
        ).toEqual(["This table cannot be shown."]);
        expect(container.querySelector("table")).toBeNull();
        expect(errors()).toEqual([LINE]);
      },
    );
  });

  it.each([
    ['the text "true"', "true"],
    ["the number 1", 1],
  ])(
    "stickyHeader %s shows only the fixed alert, no table, and logs variantInvalid",
    (_, stickyHeader) => {
      const { container } = mount({ stickyHeader: cast(stickyHeader) });
      expect(
        screen.getAllByRole("alert").map((alert) => alert.textContent),
      ).toEqual(["This table cannot be shown."]);
      expect(container.querySelector("table")).toBeNull();
      expect(errors()).toEqual([
        "SvelteDT: variantInvalid: A table variant setting is not valid.",
      ]);
    },
  );

  // The refusal alone passes when the feature is broken: a valid offset still shows the table
  it.each([0, 48, 48.5])(
    "stickyTop %s with stickyHeader shows the table",
    (stickyTop) => {
      mount({ stickyHeader: true, stickyTop });
      expect(screen.getByRole("table")).toBeTruthy();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(errors()).toEqual([]);
    },
  );

  // With several faults at once the faults of RND-05, SORT-15, FILT-32, COL-25, SEL-10 and CHILD-09 come first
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
      "SvelteDT: filterInvalid: A column filter is not valid: columns[0].",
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
    [
      "a detail of 5",
      { detail: cast(5) },
      "SvelteDT: detailInvalid: The row details are not valid.",
    ],
  ])("with %s, the line names the first fault", (_, props, line) => {
    mount({ ...props, stickyHeader: true, stickyTop: -1 });
    expect(errors()).toEqual([line]);
  });
});
