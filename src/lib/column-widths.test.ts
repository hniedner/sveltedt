import { fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DetailTable from "../../test/DetailTable.svelte";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableColumnState,
  DataTableProps,
} from "./types.ts";
import { scaleOf } from "./widths.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
const errors = useConsoleErrors({ faultsOnly: true });

// The column statements' examples: Name, Code and Date, over one row. The separators' statements are real-browser
// ones for their Tab order, box and drawing (site/browser/columns-widths.spec.ts); these rows are the ones COL-21 and
// COL-22 give at the component layer: the separator's name and values, and what each key emits. COL-21's "no Narrower
// or Wider in the chooser" half is run by column-chooser.test.ts, with the chooser's buttons (COL-32).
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

// The cast lets through an entry that is not a number, which the statement says is no fault
const stateOf = (widths: unknown, rest: object = {}): DataTableColumnState =>
  ({ hidden: [], ...rest, widths }) as DataTableColumnState;

// With `details`, through the fixture that declares the `detail` snippet in markup, as a consumer writes one
function mount(props: Partial<DataTableProps<Item>> = {}, details = false) {
  const oncolumnstate = vi.fn<(next: DataTableColumnState) => void>();
  const view = render(details ? DetailTable<Item> : DataTable<Item>, {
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
    ["name NaN, not finite", { name: NaN, code: 120 }, "150"],
    ["name Infinity, not finite", { name: Infinity, code: 120 }, "150"],
    ["name 1500, above the maximum", { name: 1500 }, "1000"],
  ])("widths %s: Name's separator has aria-valuenow %s", (_, widths, now) => {
    mount({ columnState: stateOf(widths) });
    const separator = nameSeparator();
    expect(separator.getAttribute("aria-valuenow")).toBe(now);
    // The same width as columnWidthValue's English default says it, grouped ("1,000") (I18N-01)
    expect(separator.getAttribute("aria-valuetext")).toBe(
      Number(now).toLocaleString("en-US"),
    );
    expect(separator.getAttribute("aria-orientation")).toBe("vertical");
    expect(separator.getAttribute("aria-valuemin")).toBe("50");
    expect(separator.getAttribute("aria-valuemax")).toBe("1000");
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

  // The cells and the table are drawn at the stylesheet's width again, not at the last widths pinned
  it("widths taken away: Name's cell and the table lose the widths they were drawn at", async () => {
    const view = mount();
    expect(
      [cellWidth("Name"), tableWidth()],
      "could not check: no width drawn",
    ).toEqual(["200px", "440px"]);
    await view.rerender({ columnState: { hidden: [] } });
    expect([cellWidth("Name"), tableWidth()]).toEqual(["", ""]);
  });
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

  // The arrows move the end edge, which is on the left in a right-to-left table; the direction is read at the key
  it.each<[string, number]>([
    ["ArrowRight", 190],
    ["ArrowLeft", 210],
  ])(
    "200 in a right-to-left table, %s: emits once, with %s",
    async (key, next) => {
      const view = mount({ columnState: given(200) });
      view.container.setAttribute("dir", "rtl");
      await fireEvent.keyDown(focusName(), { key });
      expect(view.oncolumnstate.mock.calls).toEqual([
        [{ ...given(200), widths: { code: "wide", name: next } }],
      ]);
    },
  );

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

  it("at 50, ArrowLeft: no call, and its default is still prevented, so the region does not scroll", async () => {
    const { oncolumnstate } = mount({ columnState: stateOf({ name: 50 }) });
    expect(await fireEvent.keyDown(focusName(), { key: "ArrowLeft" })).toBe(
      false,
    );
    expect(oncolumnstate).not.toHaveBeenCalled();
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

// The drag of a separator (COL-31, COL-37), where the pointers are dispatched. The simulated DOM has no pointer capture,
// so a row stubs it where a browser has it; Svelte draws a pointer event's state change after the event, so a read goes
// through flushSync. A press at x 100 on "Name width" (200 px) and a move to x draws
// the column 200 + (x - 100) px wide, towards the left in a right-to-left table.
function held(label: string) {
  const separator = screen.getByRole("separator", { name: `${label} width` });
  const pointers = new Set<number>();
  Object.assign(separator, {
    setPointerCapture: (id: number) => pointers.add(id),
    releasePointerCapture: (id: number) => pointers.delete(id),
    hasPointerCapture: (id: number) => pointers.has(id),
  });
  return separator;
}
// The clientX is set on the event, as a high-density screen gives a fraction a MouseEventInit would cut
function pointer(type: string, x: number, pointerId = 1) {
  const event = new PointerEvent(type, {
    pointerId,
    button: 0,
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(event, "clientX", { value: x });
  Object.defineProperty(event, "clientY", { value: 5 });
  return event;
}
const now = (separator: HTMLElement) => {
  flushSync();
  return separator.getAttribute("aria-valuenow");
};
const cellWidth = (label: string) => {
  flushSync();
  return document.querySelector<HTMLElement>(`th[aria-label="${label}"]`)!.style
    .width;
};
const tableWidth = () => {
  flushSync();
  return screen.getByRole("table").style.width;
};
// A press of Name's separator and a move to x
function pressAndMove(x: number) {
  const separator = held("Name");
  separator.dispatchEvent(pointer("pointerdown", 100));
  separator.dispatchEvent(pointer("pointermove", x));
  return separator;
}
const NAMED = { name: 200, code: 120, date: 120 };

describe("a pointer drag of a separator (COL-31, COL-37)", () => {
  it.each<[string, number, string]>([
    ["60 towards the end", 160, "260"],
    ["400 towards the start, clamped at 50", -300, "50"],
    ["1200 towards the end, clamped at 1000", 1300, "1000"],
  ])("%s: valuenow, Name's header cell and the table follow", (_, x, width) => {
    mount();
    const separator = pressAndMove(x);
    expect(now(separator)).toBe(width);
    expect(cellWidth("Name")).toBe(`${width}px`);
    expect([cellWidth("Code"), cellWidth("Date")]).toEqual(["120px", "120px"]);
    expect(tableWidth()).toBe(`${Number(width) + 240}px`);
  });

  // The table is drawn twice as wide on the screen as its own px say, as inside an element with `zoom: 2`
  it("inside an element the application scales by 2, 60 px of the screen are 30 of the table's: valuenow and the release", () => {
    const { oncolumnstate } = mount();
    const table = screen.getByRole("table");
    Object.defineProperty(table, "offsetWidth", { value: 440 });
    vi.spyOn(table, "getBoundingClientRect").mockReturnValue({
      width: 880,
    } as DOMRect);
    const separator = pressAndMove(160);
    expect(now(separator)).toBe("230");
    separator.dispatchEvent(pointer("pointerup", 180));
    expect(oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], widths: { ...NAMED, name: 240 } }],
    ]);
  });

  // The press focuses the separator, so Escape reaches it (COL-16), and scrolls nothing to show it: the column under
  // the pointer stays where the drag began
  it("a press focuses Name width without scrolling", () => {
    mount();
    const separator = held("Name");
    const focus = vi.spyOn(separator, "focus");
    separator.dispatchEvent(pointer("pointerdown", 100));
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  });

  it("in a right-to-left table a move towards the left widens", () => {
    const view = mount();
    view.container.setAttribute("dir", "rtl");
    expect(now(pressAndMove(40))).toBe("260");
  });

  it.each<[number, number]>([
    [160.4, 260],
    [160.6, 261],
  ])("a release at x %s emits width %s, rounded", (x, width) => {
    const { oncolumnstate } = mount();
    pressAndMove(150).dispatchEvent(pointer("pointerup", x));
    expect(oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], widths: { ...NAMED, name: width } }],
    ]);
  });

  it("a release away from the last move emits the release's width, once, the rest of columnState as given", () => {
    const columnState = stateOf({ name: 200, code: "wide" }, { x: 1 });
    const { oncolumnstate } = mount({ columnState });
    const separator = pressAndMove(150);
    separator.dispatchEvent(pointer("pointerup", 170));
    separator.dispatchEvent(pointer("pointerup", 190));
    expect(oncolumnstate.mock.calls).toEqual([
      [{ ...columnState, widths: { name: 270, code: "wide" } }],
    ]);
  });

  it("a release back at the width the drag started at: no call", () => {
    const { oncolumnstate } = mount();
    const separator = pressAndMove(160);
    expect(now(separator), "could not check: no drag").toBe("260");
    separator.dispatchEvent(pointer("pointerup", 100));
    expect(oncolumnstate).not.toHaveBeenCalled();
  });

  it("a fractional stored width, 100.4: a press draws it as it is, and its release at the same point emits nothing", () => {
    const { oncolumnstate } = mount({ columnState: stateOf({ name: 100.4 }) });
    const separator = held("Name");
    separator.dispatchEvent(pointer("pointerdown", 100));
    expect(now(separator)).toBe("100.4");
    expect(cellWidth("Name")).toBe("100.4px");
    separator.dispatchEvent(pointer("pointerup", 100));
    expect(oncolumnstate).not.toHaveBeenCalled();
  });

  const ENDS: [string, (el: HTMLElement) => void][] = [
    [
      "Escape",
      (el) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        ),
    ],
    ["pointercancel", (el) => el.dispatchEvent(pointer("pointercancel", 160))],
    [
      "lostpointercapture",
      (el) => el.dispatchEvent(pointer("lostpointercapture", 160)),
    ],
  ];
  it.each(ENDS)(
    "%s: no emit at the release, valuenow back to 200",
    (_, end) => {
      const { oncolumnstate } = mount();
      const separator = pressAndMove(160);
      expect(now(separator), "could not check: no drag").toBe("260");
      end(separator);
      expect(now(separator)).toBe("200");
      expect(tableWidth()).toBe("440px");
      separator.dispatchEvent(pointer("pointerup", 160));
      expect(oncolumnstate).not.toHaveBeenCalled();
    },
  );

  it.each<
    [string, Partial<DataTableProps<Item>>, Partial<DataTableProps<Item>>]
  >([
    [
      "Name hidden",
      { columnState: stateOf({ ...NAMED }, { hidden: ["name"] }) },
      { columnState: stateOf(NAMED) },
    ],
    [
      "oncolumnstate removed",
      { oncolumnstate: undefined },
      { oncolumnstate: vi.fn() },
    ],
  ])(
    "%s during the drag: no emit, and the separator back has 200",
    async (_, gone, back) => {
      const { oncolumnstate, rerender } = mount();
      const separator = pressAndMove(160);
      expect(now(separator), "could not check: no drag").toBe("260");
      await rerender(gone);
      separator.dispatchEvent(pointer("pointerup", 160));
      expect(oncolumnstate).not.toHaveBeenCalled();
      await rerender(back);
      expect(now(screen.getByRole("separator", { name: "Name width" }))).toBe(
        "200",
      );
    },
  );

  it("a second pointer pressing Code width during the drag starts nothing; the first release emits once", () => {
    const { oncolumnstate } = mount();
    const code = held("Code");
    const separator = pressAndMove(160);
    code.dispatchEvent(pointer("pointerdown", 100, 2));
    code.dispatchEvent(pointer("pointermove", 180, 2));
    expect(now(code)).toBe("120");
    code.dispatchEvent(pointer("pointerup", 180, 2));
    expect(oncolumnstate).not.toHaveBeenCalled();
    separator.dispatchEvent(pointer("pointerup", 160));
    expect(oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], widths: { ...NAMED, name: 260 } }],
    ]);
  });

  it("another column hidden during the drag keeps it: the release emits", async () => {
    const { oncolumnstate, rerender } = mount();
    const separator = pressAndMove(160);
    await rerender({ columnState: stateOf(NAMED, { hidden: ["code"] }) });
    separator.dispatchEvent(pointer("pointerup", 160));
    expect(oncolumnstate.mock.calls).toEqual([
      [{ hidden: ["code"], widths: { ...NAMED, name: 260 } }],
    ]);
  });

  it("Right during the drag emits nothing, so the gesture emits once", async () => {
    const { oncolumnstate } = mount();
    const separator = pressAndMove(160);
    expect(now(separator), "could not check: no drag").toBe("260");
    await fireEvent.keyDown(separator, { key: "ArrowRight" });
    expect(oncolumnstate).not.toHaveBeenCalled();
    separator.dispatchEvent(pointer("pointerup", 160));
    expect(oncolumnstate).toHaveBeenCalledOnce();
  });

  it("a drag of Date's grip and a drag of Name width held at once each emit on their own release", () => {
    const { oncolumnstate } = mount();
    const nameCell = document.querySelector("th[aria-label=Name]")!;
    // The simulated DOM has no elementsFromPoint: the grip's release reads Name's header cell under it
    onTestFinished(() => {
      Reflect.deleteProperty(document, "elementsFromPoint");
    });
    Object.defineProperty(document, "elementsFromPoint", {
      configurable: true,
      value: () => [nameCell, nameCell.parentElement, document.body],
    });
    const grip = document.querySelector<HTMLElement>(
      "th[aria-label=Date] [data-sdt-grip]",
    )!;
    Object.assign(grip, {
      setPointerCapture: vi.fn(),
      releasePointerCapture: vi.fn(),
      hasPointerCapture: () => true,
    });
    grip.dispatchEvent(pointer("pointerdown", 5, 2));
    const separator = pressAndMove(160);
    grip.dispatchEvent(pointer("pointerup", 5, 2));
    expect(oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], widths: NAMED, order: ["date", "name", "code"] }],
    ]);
    separator.dispatchEvent(pointer("pointerup", 160));
    // Built on the columnState the table holds, which the test never changes: no `order` from the first emit
    expect(oncolumnstate.mock.calls[1]).toEqual([
      { hidden: [], widths: { ...NAMED, name: 260 } },
    ]);
  });
});

// The box column and the details column while the columns are resizable (SEL-12, CHILD-12, whose drawn widths are
// real-browser rows in site/browser/select.spec.ts): each pinned at 40 px and counted in the table's width, per column
// given, so a sum off by one column shows; neither pinned, nor the table, while the columns are not resizable
const withBox = {
  selection: {
    isSelected: () => false,
    name: ({ row }: { row: Item }) => `Select row ${row.name}`,
  },
  onselectrow: () => undefined,
  onselectpage: () => undefined,
};
// The details column's props but the snippet, which the fixture gives (mount's `details`)
const withDetails = {
  detailName: ({ row }: { row: Item }) => `Details for ${row.name}`,
  expanded: [],
  onexpand: () => undefined,
};
// The style width of the box column's and the details column's header cells, "" for a cell that is not there
const controlWidths = () => {
  flushSync();
  const box = screen
    .queryByRole("checkbox", { name: "Select all rows on this page" })
    ?.closest("th");
  const details = screen.queryByRole("columnheader", { name: "Details" });
  return [box?.style.width ?? "", details?.style.width ?? ""];
};

describe("the box and details columns while resizable (SEL-12, CHILD-12)", () => {
  it.each<[string, Partial<DataTableProps<Item>>, boolean, string, string[]]>([
    ["neither", {}, false, "440px", ["", ""]],
    ["selection only", withBox, false, "480px", ["40px", ""]],
    ["detail only", withDetails, true, "480px", ["", "40px"]],
    ["both", { ...withBox, ...withDetails }, true, "520px", ["40px", "40px"]],
  ])(
    "%s: the table's width and the control cells' widths",
    (_, props, details, table, cells) => {
      mount(props, details);
      expect(tableWidth()).toBe(table);
      expect(controlWidths()).toEqual(cells);
    },
  );

  it("selection given after mount: pinned and counted", async () => {
    const { rerender } = mount();
    expect(tableWidth(), "could not check: not resizable").toBe("440px");
    await rerender(withBox);
    expect(tableWidth()).toBe("480px");
    expect(controlWidths()).toEqual(["40px", ""]);
  });

  it("the details column appearing after mount (an invalid `expanded` made valid): pinned and counted", async () => {
    const invalid = { expanded: "r1" } as unknown as Partial<
      DataTableProps<Item>
    >;
    const { rerender } = mount({ ...withDetails, ...invalid }, true);
    expect(
      screen.queryByRole("table"),
      "could not check: the table is shown",
    ).toBeNull();
    await rerender({ expanded: [] });
    expect(tableWidth()).toBe("480px");
    expect(controlWidths()).toEqual(["", "40px"]);
  });

  it("columnState without widths (not resizable): neither cell nor the table has a width", async () => {
    const { rerender } = mount({ ...withBox, ...withDetails }, true);
    expect(tableWidth(), "could not check: not resizable").toBe("520px");
    await rerender({ columnState: { hidden: [] } });
    expect(tableWidth()).toBe("");
    expect(controlWidths()).toEqual(["", ""]);
  });
});

// No marker: COL-33's fixed layout is a real-browser statement (site/browser/columns-widths.spec.ts); these rows pin the
// class that carries it (docs/styling.md, "Column widths"), on the table exactly while the columns are resizable
describe("the fixed layout's class (COL-33)", () => {
  it.each<[string, Partial<DataTableProps<Item>>, boolean]>([
    ["resizable", {}, true],
    ["no widths given", { columnState: { hidden: [] } }, false],
    ["no oncolumnstate given", { oncolumnstate: undefined }, false],
  ])("%s: sdt-fixed on the table %s", (_, props, fixed) => {
    mount(props);
    const classes = [...screen.getByRole("table").classList];
    expect(classes.includes("sdt-fixed")).toBe(fixed);
    // The rest of the class list stays as it is without the layout: no class from the sizing state
    expect(classes.filter((name) => name !== "sdt-fixed")).toEqual([
      "sdt-table",
      "sdt-striped",
      "sdt-hover",
    ]);
  });
});

// COL-21's columns are resizable only while the input is valid: invalid input with `widths` and `oncolumnstate` given
// shows the alert alone (RND-05), with no sum of widths read from columns that cannot be listed
describe("invalid input while widths and oncolumnstate are given (COL-21, RND-05)", () => {
  it.each<[string, Record<string, unknown>]>([
    ["columns not a list", { columns: "name" }],
    ["a column null", { columns: [columns[0], null] }],
    [
      "hidden not a list",
      { columnState: stateOf({ name: 200 }, { hidden: 5 }) },
    ],
  ])("%s: the alert, no table", (_, invalid) => {
    const { container } = mount(invalid);
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toEqual(["This table cannot be shown."]);
    expect(container.querySelector("table")).toBeNull();
    expect(errors()).toEqual([expect.stringMatching(/^SvelteDT: \w+/)]);
  });
});

describe("the scale of an element", () => {
  it.each([
    ["drawn as wide as its own px say", 300, 300, 1],
    ["scaled up", 300, 450, 1.5],
    ["scaled down", 300, 150, 0.5],
    ["without a layout, as in jsdom", 0, 0, 1],
    ["with a box a test gave it and no width of its own", 0, 300, 1],
  ])("%s", (_name, own, drawn, scale) => {
    const element = document.createElement("div");
    Object.defineProperty(element, "offsetWidth", { value: own });
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
      width: drawn,
    } as DOMRect);
    expect(scaleOf(element)).toBe(scale);
  });
});
