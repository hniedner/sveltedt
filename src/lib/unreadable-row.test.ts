// One unreadable record costs its own row, not the table (#1864): what the table shows where a function of the
// application throws for some rows and works for the others
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import DetailTable from "../../test/DetailTable.svelte";
import type { DataTableColumn, DataTableProps } from "./types.ts";

interface Item {
  id: string;
  name: string;
  code: string;
}
const ann: Item = { id: "ord-91", name: "Ann", code: "A-1" };
const ben: Item = { id: "ord-92", name: "Ben", code: "B-2" };
const cat: Item = { id: "ord-93", name: "Cat", code: "C-3" };
const rows: Item[] = [ann, ben, cat];

const SECRET = "token-9";
// `good`, but for Ben's row, for which it throws
const notBen =
  <C extends { readonly row: Item }, T>(good: (context: C) => T) =>
  (context: C): T => {
    if (context.row.id === ben.id) throw new Error(SECRET, { cause: SECRET });
    return good(context);
  };

const name: DataTableColumn<Item> = {
  id: "name",
  label: "Name",
  value: ({ row }) => row.name,
};
const code: DataTableColumn<Item> = {
  id: "code",
  label: "Code",
  value: ({ row }) => row.code,
};
const brokenCode: DataTableColumn<Item> = {
  ...code,
  value: notBen(({ row }) => row.code),
};

type Props = Partial<DataTableProps<Item>>;
const base = {
  rows,
  columns: [name, code],
  getRowId: ({ row }: { row: Item }) => row.id,
  caption: "Orders",
  regionLabel: "Orders table",
};
const mount = (props: Props) =>
  render(DetailTable<Item>, { ...base, detail: undefined, ...props });

// Everything written to the console, one entry per call with all its arguments
let written: unknown[][] = [];
beforeEach(() => {
  written = [];
  for (const method of ["error", "warn", "log", "info"] as const)
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      written.push(args);
    });
});
afterEach(() => {
  vi.restoreAllMocks();
});

const bodyRows = (): HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>("tbody > tr"),
];
// The text of each body cell, row by row
const texts = (): string[][] =>
  bodyRows().map((tr) =>
    [...tr.querySelectorAll("td, th")].map((cell) => cell.textContent.trim()),
  );
const classesIn = (column: string): string[][] =>
  bodyRows().map((tr) => [
    ...(tr.querySelector(`[data-sdt-column="${column}"]`)?.classList ?? []),
  ]);
const noAlert = (): void => {
  expect(screen.queryByRole("alert")).toBeNull();
};

describe("a column's value that throws for one row", () => {
  it.each<[string, Props, boolean, string]>([
    ["a cell", {}, false, "Not readable"],
    ["a row header", {}, true, "Not readable"],
    [
      "a cell, in the application's own word",
      { messages: { unreadable: "Illisible" } },
      false,
      "Illisible",
    ],
  ])(
    "says so in %s and marks it; every other cell is as ever",
    (_row, props, rowHeader, word) => {
      mount({ ...props, columns: [name, { ...brokenCode, rowHeader }] });
      noAlert();
      expect(texts()).toEqual([
        ["Ann", "A-1"],
        ["Ben", word],
        ["Cat", "C-3"],
      ]);
      expect(
        classesIn("code").map((list) => list.includes("sdt-unreadable")),
      ).toEqual([false, true, false]);
      expect(
        classesIn("name").map((list) => list.includes("sdt-unreadable")),
      ).toEqual([false, false, false]);
    },
  );
});

describe("a class hook that throws for one row", () => {
  it("rowClass: that row has no class of it, the others keep theirs", () => {
    mount({ rowClass: notBen(() => "hot") });
    noAlert();
    expect(bodyRows().map((tr) => tr.classList.contains("hot"))).toEqual([
      true,
      false,
      true,
    ]);
    expect(texts()[1]).toEqual(["Ben", "B-2"]);
  });

  it("cellClass: that cell has none, the others keep theirs", () => {
    mount({
      cellClass: ({ row, column }) => {
        if (row.id === ben.id && column.id === "code") throw new Error(SECRET);
        return "hot";
      },
    });
    noAlert();
    const hot = (column: string) =>
      classesIn(column).map((list) => list.includes("hot"));
    expect(hot("code")).toEqual([true, false, true]);
    expect(hot("name")).toEqual([true, true, true]);
    expect(texts()[1]).toEqual(["Ben", "B-2"]);
  });
});

const rowName = ({ row }: { row: Item }): string => "Select " + row.name;
const selectionProps = (
  selection: Partial<NonNullable<Props["selection"]>>,
): Props => ({
  selection: {
    isSelected: ({ row }) => row.id !== ben.id,
    name: rowName,
    ...selection,
  },
  onselectrow: vi.fn(),
  onselectpage: vi.fn(),
});
const boxNames = (): (string | null)[] =>
  within(document.querySelector("tbody") as HTMLElement)
    .queryAllByRole("checkbox")
    .map((box) => box.getAttribute("aria-label"));

describe("a control's name that throws for one row", () => {
  it("selection.name: that box is named by the row's id", () => {
    mount(selectionProps({ name: notBen(rowName) }));
    noAlert();
    expect(boxNames()).toEqual(["Select Ann", "ord-92", "Select Cat"]);
  });

  it("detailName: that button is named by the row's id", () => {
    render(DetailTable<Item>, {
      ...base,
      detailName: notBen(({ row }: { row: Item }) => "More on " + row.name),
      expanded: [],
      onexpand: vi.fn(),
    });
    noAlert();
    expect(
      within(document.querySelector("tbody") as HTMLElement)
        .queryAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["More on Ann", "ord-92", "More on Cat"]);
  });
});

describe("a selection question that throws for one row", () => {
  // Whether Ben's box is checked: `isSelectable` alone leaves what `isSelected` says
  it.each<[string, Props, boolean]>([
    [
      "isSelectable, a selected row",
      selectionProps({
        isSelected: () => true,
        isSelectable: notBen(() => true),
      }),
      true,
    ],
    [
      "isSelectable, a row not selected",
      selectionProps({ isSelectable: notBen(() => true) }),
      false,
    ],
    ["isSelected", selectionProps({ isSelected: notBen(() => true) }), false],
  ])(
    "%s: that box is disabled, and the header box leaves the row out",
    async (_hook, props, checked) => {
      mount(props);
      noAlert();
      const boxes = within(
        document.querySelector("tbody") as HTMLElement,
      ).getAllByRole<HTMLInputElement>("checkbox");
      expect(
        boxes.map((box) => [box.checked, box.getAttribute("aria-disabled")]),
      ).toEqual([
        [true, null],
        [checked, "true"],
        [true, null],
      ]);
      const all = screen.getByRole<HTMLInputElement>("checkbox", {
        name: "Select all rows on this page",
      });
      expect([all.checked, all.indeterminate]).toEqual([true, false]);
      await fireEvent.click(boxes[1]);
      expect(props.onselectrow).not.toHaveBeenCalled();
      expect(boxes[1].checked).toBe(checked);
    },
  );
});

describe("a function that throws for every row", () => {
  const always = (): never => {
    throw new Error(SECRET);
  };
  const boxes = (): HTMLInputElement[] =>
    within(
      document.querySelector("tbody") as HTMLElement,
    ).queryAllByRole<HTMLInputElement>("checkbox");
  it.each<[string, Props, () => void]>([
    [
      "a column's value",
      { columns: [name, { ...code, value: always }] },
      () => {
        expect(texts().map((cells) => cells[1])).toEqual([
          "Not readable",
          "Not readable",
          "Not readable",
        ]);
      },
    ],
    [
      "rowClass",
      { rowClass: always },
      () => {
        expect(bodyRows().map((tr) => [...tr.classList])).toEqual(
          Array(3).fill(["sdt-row"]),
        );
      },
    ],
    [
      "cellClass",
      { cellClass: always },
      () => {
        expect(texts()[2]).toEqual(["Cat", "C-3"]);
      },
    ],
    [
      "selection.name",
      selectionProps({ name: always }),
      () => {
        expect(boxNames()).toEqual(["ord-91", "ord-92", "ord-93"]);
      },
    ],
    [
      "selection.isSelected",
      selectionProps({ isSelected: always }),
      () => {
        expect(boxes().map((box) => box.getAttribute("aria-disabled"))).toEqual(
          ["true", "true", "true"],
        );
      },
    ],
    [
      "selection.isSelectable",
      selectionProps({ isSelectable: always }),
      () => {
        expect(boxes().map((box) => box.getAttribute("aria-disabled"))).toEqual(
          ["true", "true", "true"],
        );
      },
    ],
    [
      "isUnreadable",
      { isUnreadable: always },
      () => {
        expect(bodyRows()).toHaveLength(3);
      },
    ],
  ])("%s: no alert, each row loses its own part", (_what, props, lost) => {
    mount(props);
    noAlert();
    lost();
  });
});

describe("the console line of a function that throws", () => {
  // Ben's and Cat's rows fail, so "once" is not "once per row", and the line names Ben's, the first: 1, from 0
  const notAnn =
    <C extends { readonly row: Item }, T>(good: (context: C) => T) =>
    (context: C): T => {
      if (context.row.id !== ann.id) throw new Error(SECRET, { cause: SECRET });
      return good(context);
    };
  // A new function at each call, so the table asks again
  const places: [string, () => Props][] = [
    [
      'value of the column id "code"',
      () => ({
        columns: [name, { ...code, value: notAnn(({ row }) => row.code) }],
      }),
    ],
    ["rowClass", () => ({ rowClass: notAnn(() => "hot") })],
    [
      'cellClass of the column id "code"',
      () => {
        const hot = notAnn(() => "hot");
        return {
          cellClass: (context) =>
            context.column.id === "code" ? hot(context) : "",
        };
      },
    ],
    ["selection.name", () => selectionProps({ name: notAnn(rowName) })],
    [
      "selection.isSelected",
      () => selectionProps({ isSelected: notAnn(() => true) }),
    ],
    [
      "selection.isSelectable",
      () => selectionProps({ isSelectable: notAnn(() => true) }),
    ],
    [
      "detailName",
      () => ({
        detailName: notAnn(({ row }: { row: Item }) => row.name),
        onexpand: vi.fn(),
      }),
    ],
    ["isUnreadable", () => ({ isUnreadable: notAnn(() => false) })],
  ];
  it.each(places)(
    "of %s names that place and the row's index, once for each list, and no value, id or thrown text",
    async (place, props) => {
      // Without a `detail` of its own the fixture gives its snippet
      const given = (): Props => ({
        ...(place === "detailName" ? {} : { detail: undefined }),
        ...props(),
      });
      // A list of its own: the console hears once for each list, whatever test gave it before
      const view = render(DetailTable<Item>, {
        ...base,
        rows: [...rows],
        ...given(),
      });
      const line = [`SvelteDT: ${place} threw at row 1.`];
      expect(written).toEqual([line]);

      await view.rerender(given());
      await tick();
      expect(written).toEqual([line]);

      await view.rerender({ rows: rows.map((row) => ({ ...row })) });
      await tick();
      expect(written).toEqual([line, line]);

      const said = written.flat().join(" ");
      for (const kept of [SECRET, "ord-9", "Ben", "B-2", "Cat", "C-3"])
        expect(said).not.toContain(kept);
    },
  );

  // The method is part of it: an application's log collector reads errors
  it("goes to console.error", () => {
    mount({ rows: [...rows], rowClass: notBen(() => "hot") });
    expect(vi.mocked(console.error).mock.calls).toEqual([
      ["SvelteDT: rowClass threw at row 1."],
    ]);
  });

  // 600 rows come in parts (ROWS-02), and are still one list, whose rows keep their index
  it("comes once for a large page that is added in parts, with the row's index in the whole list", async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const many = Array.from({ length: 600 }, (_, i) => ({
      id: `p${i}`,
      name: `Name ${i}`,
      code: "c",
    }));
    mount({
      rows: many,
      rowClass: ({ row }) => {
        if (row.id === "p150" || row.id === "p450") throw new Error(SECRET);
        return "";
      },
    });
    // The precondition: the page was not drawn whole at once
    expect(bodyRows().length).toBeLessThan(150);
    await vi.advanceTimersByTimeAsync(2000);
    expect(bodyRows()).toHaveLength(600);
    expect(written).toEqual([["SvelteDT: rowClass threw at row 150."]]);
  });
});

describe("isUnreadable", () => {
  const isBen = ({ row }: { row: Item }) => row.id === ben.id;
  const SAID =
    "The row above could not be read for this search, filter or sort.";

  it.each<[string, Props, string]>([
    ["the default words", {}, SAID],
    [
      "the application's own words",
      { messages: { unreadableRow: "Ligne illisible." } },
      "Ligne illisible.",
    ],
  ])(
    "puts one marked cell across every column right under the row, with %s",
    (_row, props, said) => {
      mount({
        ...props,
        ...selectionProps({}),
        isUnreadable: isBen,
        rowClass: () => "hot",
      });
      expect(texts()).toEqual([
        ["", "Ann", "A-1"],
        ["", "Ben", "B-2"],
        [said],
        ["", "Cat", "C-3"],
      ]);
      const under = bodyRows()[2];
      const cell = within(under).getByRole("cell");
      expect(cell.getAttribute("colspan")).toBe("3");
      expect(cell.classList.contains("sdt-unreadable")).toBe(true);
      expect(under.classList.contains("hot")).toBe(false);
      expect(under.classList.contains("sdt-row")).toBe(false);
      expect(within(under).queryAllByRole("checkbox")).toEqual([]);
    },
  );

  it("that throws is as false: no row under that one, and the others keep theirs", () => {
    mount({ isUnreadable: notBen(() => true) });
    noAlert();
    expect(texts()).toEqual([
      ["Ann", "A-1"],
      [SAID],
      ["Ben", "B-2"],
      ["Cat", "C-3"],
      [SAID],
    ]);
  });

  // The line under an unreadable row stands between the row and its detail row: focus must not be lost to it
  const detailed = (props: Props = {}) =>
    render(DetailTable<Item>, {
      ...base,
      isUnreadable: isBen,
      detailName: ({ row }: { row: Item }) => "More on " + row.name,
      expanded: [ben.id],
      onexpand: vi.fn(),
      ...props,
    });

  it("a detail row that closes while focus is in it hands focus to its row's button", async () => {
    const view = detailed();
    screen.getByRole("link", { name: "Open Ben" }).focus();
    await view.rerender({ expanded: [] });
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "More on Ben" }),
    );
  });

  it("focus in the detail row stays there when its row moves", async () => {
    const view = detailed();
    const link = screen.getByRole("link", { name: "Open Ben" });
    link.focus();
    // An order in which Svelte moves Ben's rows themselves, which drops their focus
    await view.rerender({ rows: [ann, cat, ben] });
    await tick();
    expect(document.activeElement).toBe(link);
  });

  it("stands before the row's open detail row, and spans the details column too", () => {
    render(DetailTable<Item>, {
      ...base,
      isUnreadable: isBen,
      detailName: ({ row }: { row: Item }) => "More on " + row.name,
      expanded: [ben.id],
      onexpand: vi.fn(),
    });
    expect(texts().map((cells) => cells.join("|"))).toEqual([
      "|Ann|A-1",
      "|Ben|B-2",
      SAID,
      expect.stringContaining("More about Ben"),
      "|Cat|C-3",
    ]);
    expect(
      within(bodyRows()[2]).getByRole("cell").getAttribute("colspan"),
    ).toBe("3");
  });
});
