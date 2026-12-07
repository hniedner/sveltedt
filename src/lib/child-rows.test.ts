import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import StateTable from "../../test/StateTable.svelte";
import DetailTable from "../../test/DetailTable.svelte";
import type {
  DataTableColumn,
  DataTableProps,
  DataTableSelection,
} from "./types.ts";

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
// The props every fixture gets, `expanded` and `onexpand` aside
const given = {
  rows: [r1, r2],
  columns,
  getRowId,
  caption: "Orders",
  regionLabel: "Orders table",
  detailName,
};
// The table with child rows (the fixture's `detail` snippet), none open, and a spy for `onexpand`
function mount(props: Props = {}) {
  const onexpand = vi.fn<(next: (string | number)[]) => void>();
  const view = render(DetailTable<Item>, {
    ...given,
    expanded: [],
    onexpand,
    ...props,
  });
  return { ...view, onexpand };
}

// Invalid input in tests the types do not allow
const cast = (value: unknown): never => value as never;
const errors = useConsoleErrors();

const selection: DataTableSelection<Item> = {
  isSelected: () => false,
  name: ({ row }) => "Select row " + row.name,
};
const selectionProps: Props = {
  selection,
  onselectrow: () => {},
  onselectpage: () => {},
};
const button = (name: string): HTMLButtonElement =>
  screen.getByRole<HTMLButtonElement>("button", { name });
const body = (): HTMLElement => document.querySelector("tbody") as HTMLElement;
const bodyRows = (): HTMLElement[] => within(body()).getAllByRole("row");
const textOf = (element: Element): string =>
  element.textContent.replace(/\s+/g, " ").trim();
// Each body row in order: a data row as its Name cell's text, a row of one cell as that cell's text
const bodyShape = (): string[] =>
  bodyRows().map((row) => {
    const cells = within(row).getAllByRole("cell");
    return cells.length === 1
      ? textOf(cells[0])
      : textOf(row.querySelector('[data-sdt-column="name"]') as Element);
  });
// Each column header as the user meets it: the box column's as "box", every other by its text
const headers = (): string[] =>
  screen
    .getAllByRole("columnheader")
    .map((cell) =>
      cell.querySelector('input[type="checkbox"]') ? "box" : textOf(cell),
    );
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
    [
      "detailName left out, status 'loading' with the rows left out (the check needs no row)",
      { detailName: undefined, status: "loading", rows: undefined },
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
      "SvelteDT: filterInvalid: A column filter is not valid: columns[0].",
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

// @spec("CHILD-01")
describe("CHILD-01", () => {
  it.each<[string, Props, string[]]>([
    ["detail given", {}, ["Details", "Name", "Code", "Date"]],
    [
      "detail and selection given",
      selectionProps,
      ["box", "Details", "Name", "Code", "Date"],
    ],
    [
      "a fourth given column labelled Details",
      { columns: [...columns, { ...column("name", "Details"), id: "more" }] },
      ["Details", "Name", "Code", "Date", "Details"],
    ],
  ])("%s: the leading columns, in order", (_, props, expected) => {
    mount(props);
    expect(headers()).toEqual(expected);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("detailName and onexpand given, no detail: no details column and no details button", () => {
    mount({ detail: undefined });
    expect(headers()).toEqual(["Name", "Code", "Date"]);
    expect(screen.queryAllByRole("columnheader", { name: "Details" })).toEqual(
      [],
    );
    expect(screen.queryAllByRole("button", { name: /^Details for/ })).toEqual(
      [],
    );
  });

  it("with a given column labelled Details, two column headers are named Details", () => {
    mount({
      columns: [...columns, { ...column("name", "Details"), id: "more" }],
    });
    expect(
      screen.getAllByRole("columnheader", { name: "Details" }),
    ).toHaveLength(2);
  });

  it("the details header cell is a th with scope col, named Details, with no visible text", () => {
    mount();
    const [cell] = screen.getAllByRole("columnheader", { name: "Details" });
    expect(cell).toBe(screen.getAllByRole("columnheader")[0]);
    expect(cell.tagName).toBe("TH");
    expect(cell.getAttribute("scope")).toBe("col");
    const visible = cell.cloneNode(true) as HTMLElement;
    for (const hidden of visible.querySelectorAll(".sdt-sr-only"))
      hidden.remove();
    expect(visible.textContent.trim()).toBe("");
  });

  it.each<[string, Props, number]>([
    ["without selection", {}, 0],
    ["with selection", selectionProps, 1],
  ])(
    "%s, each body row's details cell holds one button named by detailName",
    (_, props, at) => {
      mount(props);
      expect(
        bodyRows().map((row) =>
          within(within(row).getAllByRole("cell")[at])
            .getAllByRole("button")
            .map((b) => b.getAttribute("aria-label")),
        ),
      ).toEqual([["Details for Beta"], ["Details for alpha"]]);
    },
  );
});

// @spec("CHILD-02")
describe("CHILD-02", () => {
  const seven: Props["getRowId"] = ({ row }) => (row.id === "r1" ? 7 : row.id);
  it.each<[string, Props, [string, string]]>([
    ["expanded ['r1']", { expanded: ["r1"] }, ["true", "false"]],
    ["expanded []", { expanded: [] }, ["false", "false"]],
    ["expanded ['r9'], on no row", { expanded: ["r9"] }, ["false", "false"]],
    [
      "getRowId giving 7 for r1, expanded ['7']",
      { getRowId: seven, expanded: ["7"] },
      ["true", "false"],
    ],
  ])("%s: aria-expanded of Beta's and alpha's buttons", (_, props, states) => {
    mount(props);
    expect([
      button("Details for Beta").getAttribute("aria-expanded"),
      button("Details for alpha").getAttribute("aria-expanded"),
    ]).toEqual(states);
    expect(errors()).toEqual([]);
  });
});

// @spec("CHILD-03")
describe("CHILD-03", () => {
  const seven: Props["getRowId"] = ({ row }) => (row.id === "r1" ? 7 : row.id);
  it.each<[string, (string | number)[], Props, (string | number)[]]>([
    ["[]", [], {}, ["r1"]],
    ["['r1']", ["r1"], {}, []],
    ["['r9', 'r2']", ["r9", "r2"], {}, ["r9", "r2", "r1"]],
    ["['r9', 'r1', 'r2']", ["r9", "r1", "r2"], {}, ["r9", "r2"]],
    ["[], getRowId giving 7 for r1", [], { getRowId: seven }, [7]],
    ["['7', 7], getRowId giving 7 for r1", ["7", 7], { getRowId: seven }, []],
  ])(
    "expanded %s: a press on Beta's button emits the whole next list once",
    async (_, expanded, props, next) => {
      const given = [...expanded];
      const { onexpand } = mount({ ...props, expanded });
      await fireEvent.click(button("Details for Beta"));
      expect(onexpand.mock.calls).toEqual([[next]]);
      expect(expanded).toEqual(given);
      expect(onexpand.mock.calls[0][0]).not.toBe(expanded);
    },
  );
  it("expanded left out: a press on Beta's button emits ['r1'] once", async () => {
    const { onexpand } = mount({ expanded: undefined });
    await fireEvent.click(button("Details for Beta"));
    expect(onexpand.mock.calls).toEqual([[["r1"]]]);
  });
});

// @spec("CHILD-04")
describe("CHILD-04", () => {
  it("a press changes nothing on screen until expanded changes", async () => {
    mount();
    await fireEvent.click(button("Details for Beta"));
    expect(button("Details for Beta").getAttribute("aria-expanded")).toBe(
      "false",
    );
    expect(bodyShape()).toEqual(["Beta", "alpha"]);
  });
});

// @spec("CHILD-05")
describe("CHILD-05", () => {
  it.each<[string, string[], string[]]>([
    ["['r1']", ["r1"], ["Beta", "More about Beta Open Beta", "alpha"]],
    [
      "['r1', 'r2']",
      ["r1", "r2"],
      [
        "Beta",
        "More about Beta Open Beta",
        "alpha",
        "More about alpha Open alpha",
      ],
    ],
    ["[]", [], ["Beta", "alpha"]],
  ])("expanded %s: the rows of the body", (_, expanded, shape) => {
    mount({ expanded });
    expect(bodyShape()).toEqual(shape);
  });

  it.each<[string, Props, string]>([
    ["Name, Code, Date and the details column", {}, "4"],
    ["Code hidden", { columnState: { hidden: ["code"] } }, "3"],
    ["with selection", selectionProps, "5"],
  ])("%s: the detail row's one cell spans them all", (_, props, span) => {
    mount({ ...props, expanded: ["r1"] });
    const detailRow = bodyRows()[1];
    const cells = within(detailRow).getAllByRole("cell");
    expect(cells).toHaveLength(1);
    expect(cells[0].getAttribute("colspan")).toBe(span);
  });
});

// @spec("CHILD-17")
describe("CHILD-17", () => {
  it.each<[string, Props, string, string]>([
    ["rows []", { rows: [] }, "4", "No data."],
    [
      "status 'stopped', expanded ['r1']",
      { status: "stopped", expanded: ["r1"] },
      "4",
      "Loading stopped",
    ],
    [
      "selection given, rows []",
      { ...selectionProps, rows: [] },
      "5",
      "No data.",
    ],
  ])(
    "%s: one body cell spans the details column too",
    (_, props, span, text) => {
      mount(props);
      const cells = within(body()).getAllByRole("cell");
      expect(cells).toHaveLength(1);
      expect(cells[0].getAttribute("colspan")).toBe(span);
      expect(textOf(cells[0])).toBe(text);
      expect(
        screen.queryByRole("button", { name: "Details for Beta" }),
      ).toBeNull();
      expect(screen.queryByText("More about Beta")).toBeNull();
    },
  );
});

// @spec("CHILD-14")
describe("CHILD-14", () => {
  it("an open row's button names its detail row in aria-controls; a closed row's has none", () => {
    mount({ expanded: ["r1"] });
    const controls = button("Details for Beta").getAttribute("aria-controls");
    expect(controls).toBeTruthy();
    expect(document.getElementById(controls as string)).toBe(bodyRows()[1]);
    expect(button("Details for alpha").hasAttribute("aria-controls")).toBe(
      false,
    );
  });

  it("both rows open: each button names its own detail row, by different ids", () => {
    mount({ expanded: ["r1", "r2"] });
    const named = ["Beta", "alpha"].map((name) => {
      const id = button("Details for " + name).getAttribute("aria-controls");
      const target = document.getElementById(id as string);
      expect(target?.textContent).toContain("More about " + name);
      return id;
    });
    expect(new Set(named).size).toBe(2);
  });
});

// @spec("CHILD-15")
describe("CHILD-15", () => {
  it("with r1 open, the live count counts the two data rows only", () => {
    mount({ expanded: ["r1"] });
    expect(bodyRows()).toHaveLength(3);
    const live = document.querySelector('[aria-live="polite"]');
    expect(live?.textContent.trim()).toBe("2 rows displayed");
  });
});

// @spec("CHILD-06")
describe("CHILD-06", () => {
  it("rows again as new objects in another order: r1's detail row is the same element, after r1", async () => {
    const { rerender } = mount({ expanded: ["r1"] });
    const before = bodyRows()[1];
    expect(textOf(before)).toBe("More about Beta Open Beta");
    await rerender({ rows: [{ ...r2 }, { ...r1 }] });
    expect(bodyShape()).toEqual(["alpha", "Beta", "More about Beta Open Beta"]);
    expect(bodyRows()[2]).toBe(before);
  });

  it("r1's id given as the number 7, then as the text '7': its detail row is the same element", async () => {
    const { rerender } = mount({
      expanded: [7],
      getRowId: ({ row }) => (row.id === "r1" ? 7 : row.id),
    });
    const before = bodyRows()[1];
    expect(textOf(before)).toBe("More about Beta Open Beta");
    await rerender({
      rows: [{ ...r1 }, { ...r2 }],
      getRowId: ({ row }: { row: Item }) => (row.id === "r1" ? "7" : row.id),
    });
    expect(bodyRows()[1]).toBe(before);
  });
});

// No marker: CHILD-13 is a real-browser statement (site/browser/select.spec.ts); these rows pin the focus move in the
// simulated DOM, where the unit gate and mutation testing can see it
describe("CHILD-13, the focus move of a closing detail row in the simulated DOM", () => {
  const link = (name: string): HTMLElement =>
    screen.getByRole("link", { name });

  it("expanded ['r1'], focus Open Beta, expanded []: focus on Details for Beta", async () => {
    const { rerender } = mount({ expanded: ["r1"] });
    link("Open Beta").focus();
    await rerender({ expanded: [] });
    expect(document.activeElement).toBe(button("Details for Beta"));
  });

  it("both open, focus Open alpha, expanded ['r1']: focus on Details for alpha", async () => {
    const { rerender } = mount({ expanded: ["r1", "r2"] });
    link("Open alpha").focus();
    await rerender({ expanded: ["r1"] });
    expect(document.activeElement).toBe(button("Details for alpha"));
  });

  // A detail row that closed before leaves nothing behind that stops the search for the one that closes now
  it("both open, expanded ['r2'], then focus Open alpha, expanded []: focus on Details for alpha", async () => {
    const { rerender } = mount({ expanded: ["r1", "r2"] });
    await rerender({ expanded: ["r2"] });
    link("Open alpha").focus();
    await rerender({ expanded: [] });
    expect(document.activeElement).toBe(button("Details for alpha"));
  });

  it("both open, focus Open alpha, expanded ['r2']: focus stays on Open alpha", async () => {
    const { rerender } = mount({ expanded: ["r1", "r2"] });
    const focused = link("Open alpha");
    focused.focus();
    await rerender({ expanded: ["r2"] });
    expect(document.activeElement).toBe(focused);
  });

  // Every element that takes focus in the container from now on. A focus call on a button that then goes is seen by
  // the application as a focus event (and in a browser may scroll)
  const focusins = (container: HTMLElement): (EventTarget | null)[] => {
    const seen: (EventTarget | null)[] = [];
    container.addEventListener("focusin", (event) => seen.push(event.target));
    return seen;
  };

  it("rows [r2] and expanded [] at once, focus Open Beta: Beta's row goes and nothing in the table takes focus", async () => {
    const { rerender, container } = mount({ expanded: ["r1"] });
    link("Open Beta").focus();
    const seen = focusins(container);
    await rerender({ rows: [r2], expanded: [] });
    expect(seen).toEqual([]);
  });

  it("detail and expanded [] at once, focus Open Beta: the details column goes and nothing in the table takes focus", async () => {
    const { rerender, container } = mount({ expanded: ["r1"] });
    link("Open Beta").focus();
    const seen = focusins(container);
    await rerender({ detail: undefined, expanded: [] });
    expect(seen).toEqual([]);
  });

  // The application's own $state, changed in place: `rows` stays the same array while its rows change
  interface Own {
    rows: Item[];
    expanded: (string | number)[];
  }
  function mountState(rows: Item[], expanded: string[]) {
    let own: Own = { rows, expanded };
    const view = render(StateTable<Item>, {
      ...given,
      rows,
      expanded,
      onexpand: () => {},
      onstate: (state: Own) => (own = state),
    });
    return { ...view, own: () => own };
  }

  it("the application sets expanded [] from its own $effect: focus on Details for Beta", async () => {
    const { rerender } = mountState([r1, r2], ["r1"]);
    link("Open Beta").focus();
    await rerender({ closing: true });
    expect(document.activeElement).toBe(button("Details for Beta"));
  });

  it("rows [r1, r2] spliced in place to [r2] and expanded [] at once, focus Open alpha: focus on Details for alpha", async () => {
    const { own } = mountState([r1, r2], ["r2"]);
    link("Open alpha").focus();
    own().rows.splice(0, 1);
    own().expanded = [];
    await tick();
    expect(document.activeElement).toBe(button("Details for alpha"));
  });

  it("rows [r1, r2, r3] spliced in place to [r1, r3] and expanded [] at once, focus Open alpha: nothing in the table takes focus", async () => {
    const r3: Item = {
      id: "r3",
      name: "gamma",
      code: "G-3",
      date: "2026-01-03",
    };
    const { own, container } = mountState([r1, r2, r3], ["r2"]);
    link("Open alpha").focus();
    const seen = focusins(container);
    own().rows.splice(1, 1);
    own().expanded = [];
    await tick();
    expect(seen).toEqual([]);
  });

  // Inside a shadow root document.activeElement is the host, so the row that holds focus is found by :focus-within
  it("inside a shadow root: focus on Details for Beta", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    try {
      const target = host.attachShadow({ mode: "open" });
      const { rerender } = render(DetailTable<Item>, {
        target,
        props: { ...given, expanded: ["r1"], onexpand: () => {} },
      });
      const shadow = within(target as unknown as HTMLElement);
      shadow.getByRole("link", { name: "Open Beta" }).focus();
      await rerender({ expanded: [] });
      expect(target.activeElement).toBe(
        shadow.getByRole("button", { name: "Details for Beta" }),
      );
    } finally {
      host.remove();
    }
  });
});

// @spec("CHILD-10")
describe("CHILD-10", () => {
  it("messages.detailsColumn names the details column, and the English default is gone", () => {
    mount({ messages: { detailsColumn: "Einzelheiten" } });
    expect(screen.getAllByRole("columnheader")[0]).toBe(
      screen.getByRole("columnheader", { name: "Einzelheiten" }),
    );
    expect(screen.queryByRole("columnheader", { name: "Details" })).toBeNull();
  });
});

// @spec("THEME-53")
describe("THEME-53", () => {
  it("puts rowClass's classes on r1's row and not on its detail row", () => {
    mount({
      expanded: ["r1"],
      rowClass: ({ row }) => (row.name === "Beta" ? "hot" : ""),
    });
    const [row, detailRow] = bodyRows();
    expect(textOf(detailRow)).toBe("More about Beta Open Beta");
    expect(row.classList.contains("hot")).toBe(true);
    expect(detailRow.classList.contains("hot")).toBe(false);
  });
});

// @spec("THEME-65")
describe("THEME-65", () => {
  it("puts cellClass's classes on every data cell, on no details cell and no detail-row cell, and never calls it with the details column", () => {
    const cellClass = vi.fn(() => "low");
    mount({ expanded: ["r1"], cellClass });
    const [first, detailRow, second] = bodyRows();
    for (const row of [first, second]) {
      const [details, ...data] = within(row).getAllByRole("cell");
      expect(within(details).getAllByRole("button")).toHaveLength(1);
      expect(details.classList.contains("low")).toBe(false);
      expect(data.map((cell) => cell.classList.contains("low"))).toEqual([
        true,
        true,
        true,
      ]);
    }
    const [detailCell] = within(detailRow).getAllByRole("cell");
    expect(textOf(detailCell)).toBe("More about Beta Open Beta");
    expect(detailCell.classList.contains("low")).toBe(false);
    for (const [context] of cellClass.mock.calls as unknown as [
      { column: DataTableColumn<Item> },
    ][])
      expect(columns).toContain(context.column);
  });
});
