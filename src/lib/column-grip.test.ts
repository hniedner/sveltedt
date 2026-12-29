import { render } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import DetailTable from "../../test/DetailTable.svelte";
import { stubView } from "../../test/view-stub.ts";
import { watchAdditions } from "../../test/watch-additions.ts";
import DataTable from "./DataTable.svelte";
import type {
  DataTableColumn,
  DataTableColumnState,
  DataTableProps,
} from "./types.ts";

interface Item {
  id: string;
  name: string;
  code: string;
  date: string;
}

// No marker: the grip's statements (COL-13 to COL-19) are real-browser ones (site/browser/columns-grip.spec.ts); these
// rows pin the grip's handlers and the table's drag bookkeeping in the simulated DOM, where unit tests, the coverage
// gate and the mutation run can see them. The simulated DOM has no pointer capture and no elementsFromPoint, so a row
// stubs them where a browser has them (on the grip, on the document) and sends the events a browser would.
const columns: DataTableColumn<Item>[] = (
  [
    ["name", "Name"],
    ["code", "Code"],
    ["date", "Date"],
  ] as const
).map(([id, label]) => ({ id, label, value: ({ row }) => row[id] }));

// `withDetail` mounts the fixture whose `detail` snippet is declared in markup
function mount(extra: Partial<DataTableProps<Item>> = {}, withDetail = false) {
  const oncolumnstate = vi.fn<(next: DataTableColumnState) => void>();
  const props: DataTableProps<Item> = {
    rows: [{ id: "r1", name: "Alpha", code: "A-1", date: "2026-01-01" }],
    columns,
    getRowId: ({ row }: { row: Item }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    columnState: { hidden: [] },
    oncolumnstate,
    ...extra,
  };
  const view = withDetail
    ? render(DetailTable<Item>, props)
    : render(DataTable<Item>, props);
  return { ...view, oncolumnstate };
}

type Table = ReturnType<typeof mount>;

// The elements a browser lists at a point over a cell of the table: the cell, then its ancestors
let at: Element[] = [];
const elementsFromPoint = vi.fn<(x: number, y: number) => Element[]>(() => at);
function stubPoint() {
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    value: elementsFromPoint,
  });
}
afterEach(() => {
  at = [];
  // The stub is an own property of the document: the simulated DOM has none on the prototype
  Reflect.deleteProperty(document, "elementsFromPoint");
});

const headerCell = (table: Table, label: string) =>
  table.container.querySelector<HTMLTableCellElement>(
    `th[aria-label="${label}"]`,
  )!;
const bodyCell = (table: Table, label: string) => {
  const index = headerCell(table, label).cellIndex;
  return table.container.querySelector<HTMLElement>(
    `.sdt-row > .sdt-cell:nth-child(${index + 1})`,
  )!;
};
const over = (cell: Element) => {
  at = [cell, cell.parentElement!, document.body, document.documentElement];
};

// A grip with the capture of a browser: the calls it takes, and the pointers it holds
function gripOf(table: Table, label: string) {
  const grip = headerCell(table, label).querySelector<HTMLElement>(
    "[data-sdt-grip]",
  )!;
  const held = new Set<number>();
  const set = vi.fn((id: number) => held.add(id));
  const release = vi.fn((id: number) => held.delete(id));
  Object.assign(grip, {
    setPointerCapture: set,
    releasePointerCapture: release,
    hasPointerCapture: (id: number) => held.has(id),
  });
  return { grip, set, release, held };
}

function pointer(
  type: string,
  init: {
    pointerId?: number;
    button?: number;
    clientX?: number;
    clientY?: number;
  } = {},
) {
  return new PointerEvent(type, {
    pointerId: 1,
    button: 0,
    clientX: 5,
    clientY: 5,
    bubbles: true,
    cancelable: true,
    ...init,
  });
}

const dropped = { hidden: [], order: ["code", "date", "name"] };

describe("the header grip (COL-13)", () => {
  it("is not there without oncolumnstate", () => {
    const table = mount({ oncolumnstate: undefined });
    expect(table.container.querySelector("[data-sdt-grip]")).toBeNull();
  });

  it("is one per header cell with it, hidden from assistive technology and no Tab stop", () => {
    const table = mount();
    for (const label of ["Name", "Code", "Date"]) {
      const grips = headerCell(table, label).querySelectorAll(
        "[data-sdt-grip]",
      );
      expect(grips).toHaveLength(1);
      expect(grips[0].getAttribute("aria-hidden")).toBe("true");
      expect(grips[0].getAttribute("tabindex")).toBe("-1");
    }
  });
});

describe("a drag of the grip (COL-14, COL-15)", () => {
  it("is started by the main button: it captures the pointer, focuses the grip and takes the default", () => {
    const table = mount();
    const name = gripOf(table, "Name");
    const down = pointer("pointerdown");
    name.grip.dispatchEvent(down);
    expect(name.set).toHaveBeenCalledExactlyOnceWith(1);
    expect(document.activeElement).toBe(name.grip);
    expect(down.defaultPrevented).toBe(true);
  });

  it("is not started by another button", () => {
    const table = mount();
    const name = gripOf(table, "Name");
    const down = pointer("pointerdown", { button: 2 });
    name.grip.dispatchEvent(down);
    expect(name.set).not.toHaveBeenCalled();
    expect(down.defaultPrevented).toBe(false);
    expect(document.activeElement).not.toBe(name.grip);
    // No drag was held, so the release moves nothing
    stubPoint();
    over(headerCell(table, "Date"));
    name.grip.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate).not.toHaveBeenCalled();
  });

  it("is not started a second time on the same grip, or by another grip, which lets its capture go", () => {
    const table = mount();
    const name = gripOf(table, "Name");
    const code = gripOf(table, "Code");
    name.grip.dispatchEvent(pointer("pointerdown"));
    name.grip.dispatchEvent(pointer("pointerdown", { pointerId: 2 }));
    expect(name.set).toHaveBeenCalledOnce();
    code.grip.dispatchEvent(pointer("pointerdown", { pointerId: 3 }));
    expect(code.set).toHaveBeenCalledExactlyOnceWith(3);
    expect(code.release).toHaveBeenCalledExactlyOnceWith(3);
    expect(document.activeElement).toBe(name.grip);
    // The first drag still holds: its release over Date's header cell emits
    stubPoint();
    over(headerCell(table, "Date"));
    name.grip.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate.mock.calls).toEqual([[dropped]]);
  });

  it.each([
    ["Date's header cell", (t: Table) => headerCell(t, "Date")],
    ["a body cell of Date", (t: Table) => bodyCell(t, "Date")],
  ])("released over %s emits the move once", (_, cell) => {
    const table = mount();
    const name = gripOf(table, "Name");
    stubPoint();
    name.grip.dispatchEvent(pointer("pointerdown"));
    over(cell(table));
    name.grip.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate.mock.calls).toEqual([[dropped]]);
  });

  it("Date's grip released over Name's header cell moves Date first, at the release's point", () => {
    const table = mount();
    const date = gripOf(table, "Date");
    stubPoint();
    date.grip.dispatchEvent(pointer("pointerdown"));
    over(headerCell(table, "Name"));
    date.grip.dispatchEvent(pointer("pointerup", { clientX: 31, clientY: 17 }));
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], order: ["date", "name", "code"] }],
    ]);
    expect(elementsFromPoint).toHaveBeenLastCalledWith(31, 17);
  });

  it.each([
    ["its own header cell", (t: Table) => [headerCell(t, "Name")]],
    ["nothing", () => []],
    [
      "the table's caption",
      (t: Table) => [t.container.querySelector("caption")!],
    ],
  ])("released over %s emits nothing", (_, cells) => {
    const table = mount();
    const name = gripOf(table, "Name");
    stubPoint();
    name.grip.dispatchEvent(pointer("pointerdown"));
    at = cells(table);
    name.grip.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate).not.toHaveBeenCalled();
  });

  it("released over a cell of a nested table in a cell of Date goes by the cell of this table that holds it", () => {
    const table = mount();
    const name = gripOf(table, "Name");
    // A table of another component in a cell: its header cell is listed before the cell that holds it, and is the first
    // of its own row
    const nested = document.createElement("table");
    const nestedHeader = nested.insertRow().insertCell();
    nestedHeader.className = "sdt-th";
    bodyCell(table, "Date").append(nested);
    stubPoint();
    name.grip.dispatchEvent(pointer("pointerdown"));
    at = [nestedHeader, bodyCell(table, "Date")];
    name.grip.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate.mock.calls).toEqual([[dropped]]);
  });

  it("is ended by a release of the held pointer only", () => {
    const table = mount();
    const name = gripOf(table, "Name");
    stubPoint();
    name.grip.dispatchEvent(pointer("pointerdown"));
    over(headerCell(table, "Date"));
    name.grip.dispatchEvent(pointer("pointerup", { pointerId: 2 }));
    expect(table.oncolumnstate).not.toHaveBeenCalled();
    name.grip.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate).toHaveBeenCalledOnce();
    // After the release it is over: a second release moves nothing
    name.grip.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate).toHaveBeenCalledOnce();
  });

  // #470: the box column's or the details column's cell before the data cells of every row (SEL-01, CHILD-01) shifts
  // no drop
  const leading: [string, Partial<DataTableProps<Item>>][] = [
    [
      "the box column",
      {
        selection: { isSelected: () => false, name: () => "Select" },
        onselectrow: () => undefined,
        onselectpage: () => undefined,
      },
    ],
    [
      "the details column",
      {
        detailName: () => "Details",
        expanded: [],
        onexpand: () => undefined,
      },
    ],
  ];
  const targets: [string, (t: Table) => Element][] = [
    ["Code's header cell", (t) => headerCell(t, "Code")],
    ["a body cell of Code", (t) => bodyCell(t, "Code")],
  ];
  it.each(
    targets.flatMap(([at, cell]) =>
      leading.map(([before, props]) => [at, before, cell, props] as const),
    ),
  )(
    "released over %s behind %s moves Name to Code's place",
    (_at, _before, cell, props) => {
      const table = mount(props, "detailName" in props);
      // The leading column is there: its header cell comes before Name's
      expect(
        table.container.querySelector("thead tr")!.firstElementChild,
      ).not.toBe(headerCell(table, "Name"));
      const name = gripOf(table, "Name");
      stubPoint();
      name.grip.dispatchEvent(pointer("pointerdown"));
      over(cell(table));
      name.grip.dispatchEvent(pointer("pointerup"));
      expect(table.oncolumnstate.mock.calls).toEqual([
        [{ hidden: [], order: ["code", "name", "date"] }],
      ]);
    },
  );

  it("is announced once as a move, when the next columnState shows it (COL-18)", async () => {
    const table = mount();
    const name = gripOf(table, "Name");
    stubPoint();
    name.grip.dispatchEvent(pointer("pointerdown"));
    over(headerCell(table, "Date"));
    name.grip.dispatchEvent(pointer("pointerup"));
    const seen = watchAdditions(
      table.container,
      "Name moved to position 3 of 3",
    );
    expect(seen.inRegion()).toBe(false);
    await tick();
    await table.rerender({ columnState: dropped });
    expect(seen.inRegion()).toBe(true);
    expect(seen.added()).toBe(1);
  });
});

describe("a drag that ends with no drop (COL-16, COL-17)", () => {
  // A drag of Name's grip over Date's header cell, that the test ends; then a release, and a drag again
  function setup() {
    const table = mount();
    const name = gripOf(table, "Name");
    stubPoint();
    name.grip.dispatchEvent(pointer("pointerdown"));
    over(headerCell(table, "Date"));
    return { table, name };
  }
  // The next drag, of the pointer 4, over Date's header cell; its release emits when the drag was started
  function nextDrag(name: ReturnType<typeof gripOf>) {
    name.grip.dispatchEvent(pointer("pointerdown", { pointerId: 4 }));
    name.grip.dispatchEvent(pointer("pointerup", { pointerId: 4 }));
  }

  it.each(["pointercancel", "lostpointercapture"])(
    "is ended by %s of the held pointer, and the release after it emits nothing",
    (type) => {
      const { table, name } = setup();
      name.grip.dispatchEvent(pointer(type, { pointerId: 2 }));
      name.grip.dispatchEvent(pointer("pointerup"));
      // The other pointer's event ended nothing, so the held one dropped
      expect(table.oncolumnstate).toHaveBeenCalledOnce();
      table.oncolumnstate.mockClear();
      name.grip.dispatchEvent(pointer("pointerdown"));
      name.grip.dispatchEvent(pointer(type));
      name.grip.dispatchEvent(pointer("pointerup"));
      expect(table.oncolumnstate).not.toHaveBeenCalled();
    },
  );

  it.each(["pointercancel", "lostpointercapture"])(
    "after %s the next drag works",
    (type) => {
      const { table, name } = setup();
      name.grip.dispatchEvent(pointer(type));
      nextDrag(name);
      expect(name.set).toHaveBeenLastCalledWith(4);
      expect(table.oncolumnstate.mock.calls).toEqual([[dropped]]);
    },
  );

  it("is ended by Escape on the grip, which no listener around the table or on the document sees", () => {
    const { table, name } = setup();
    const around = vi.fn();
    const onDocument = vi.fn();
    table.container.addEventListener("keydown", around);
    document.addEventListener("keydown", onDocument);
    try {
      expect(name.held.has(1)).toBe(true);
      const escape = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      name.grip.dispatchEvent(escape);
      expect(around).not.toHaveBeenCalled();
      expect(onDocument).not.toHaveBeenCalled();
      expect(escape.defaultPrevented).toBe(true);
      expect(name.release).toHaveBeenCalledExactlyOnceWith(1);
      name.grip.dispatchEvent(pointer("pointerup"));
      expect(table.oncolumnstate).not.toHaveBeenCalled();
      nextDrag(name);
      expect(table.oncolumnstate.mock.calls).toEqual([[dropped]]);
    } finally {
      table.container.removeEventListener("keydown", around);
      document.removeEventListener("keydown", onDocument);
    }
  });

  it("is ended by Escape that finds the capture gone, with no release of it", () => {
    const { table, name } = setup();
    name.held.clear();
    name.grip.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(name.release).not.toHaveBeenCalled();
    // Ended: the held pointer's release over Date moves nothing, and the next drag starts afresh
    name.grip.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate).not.toHaveBeenCalled();
    nextDrag(name);
    expect(table.oncolumnstate.mock.calls).toEqual([[dropped]]);
  });

  it("leaves Escape with no drag, and the other keys in a drag, to the listeners", () => {
    const table = mount();
    const name = gripOf(table, "Name");
    const around = vi.fn();
    const onDocument = vi.fn();
    table.container.addEventListener("keydown", around);
    document.addEventListener("keydown", onDocument);
    try {
      const send = (key: string) => {
        const event = new KeyboardEvent("keydown", {
          key,
          bubbles: true,
          cancelable: true,
        });
        name.grip.dispatchEvent(event);
        return event;
      };
      expect(send("Escape").defaultPrevented).toBe(false);
      expect(around).toHaveBeenCalledOnce();
      expect(onDocument).toHaveBeenCalledOnce();
      stubPoint();
      name.grip.dispatchEvent(pointer("pointerdown"));
      expect(send("a").defaultPrevented).toBe(false);
      expect(around).toHaveBeenCalledTimes(2);
      expect(onDocument).toHaveBeenCalledTimes(2);
      expect(name.release).not.toHaveBeenCalled();
      // The drag still holds
      over(headerCell(table, "Date"));
      name.grip.dispatchEvent(pointer("pointerup"));
      expect(table.oncolumnstate.mock.calls).toEqual([[dropped]]);
    } finally {
      table.container.removeEventListener("keydown", around);
      document.removeEventListener("keydown", onDocument);
    }
  });

  it("is ended by its column going, and no emit follows; the next drag of another grip works", async () => {
    const { table, name } = setup();
    await table.rerender({ columnState: { hidden: ["name"] } });
    const code = gripOf(table, "Code");
    code.grip.dispatchEvent(pointer("pointerdown", { pointerId: 5 }));
    expect(code.set).toHaveBeenCalledExactlyOnceWith(5);
    expect(code.release).not.toHaveBeenCalled();
    over(headerCell(table, "Date"));
    code.grip.dispatchEvent(pointer("pointerup", { pointerId: 5 }));
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: ["name"], order: ["name", "date", "code"] }],
    ]);
    expect(name.grip.isConnected).toBe(false);
  });

  // The release would emit even with the drag ended (the drop reads the point only), so the marks show it still held
  it("is kept when another column goes: Code hidden during Name's drag, a move over Date still marks, and the release there emits once", async () => {
    const { table, name } = setup();
    await table.rerender({ columnState: { hidden: ["code"] } });
    name.grip.dispatchEvent(pointer("pointermove"));
    expect(marks(table)).toEqual({ Name: SOURCE, Date: END });
    name.grip.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: ["code"], order: ["code", "date", "name"] }],
    ]);
  });

  it("is ended by oncolumnstate going, and a table given it again has a drag that works", async () => {
    const { table } = setup();
    await table.rerender({ oncolumnstate: undefined });
    expect(table.container.querySelector("[data-sdt-grip]")).toBeNull();
    const again = vi.fn<(next: DataTableColumnState) => void>();
    await table.rerender({ oncolumnstate: again });
    const code = gripOf(table, "Code");
    code.grip.dispatchEvent(pointer("pointerdown", { pointerId: 6 }));
    expect(code.set).toHaveBeenCalledExactlyOnceWith(6);
    over(headerCell(table, "Date"));
    code.grip.dispatchEvent(pointer("pointerup", { pointerId: 6 }));
    expect(again).toHaveBeenCalledOnce();
    expect(table.oncolumnstate).not.toHaveBeenCalled();
  });
});

// The marks of a drag (COL-39): the classes on header cells that the real browser sees drawn (columns-marks.spec.ts);
// here the table's bookkeeping of them. Each header cell that holds a mark, by its label, with its marks.
const SOURCE = "sdt-dragged";
const END = "sdt-drop-end";
const START = "sdt-drop-start";
// The marks once Svelte has drawn the state the last event set: it flushes an event's updates in a microtask
const marks = (table: Table) => {
  flushSync();
  const found: Record<string, string> = {};
  for (const cell of table.container.querySelectorAll("th")) {
    const held = [SOURCE, END, START].filter((name) =>
      cell.classList.contains(name),
    );
    if (held.length > 0)
      found[cell.getAttribute("aria-label")!] = held.join(" ");
  }
  return found;
};
const region = (table: Table) =>
  table.container.querySelector<HTMLElement>('[role="region"]')!;
// The drop line (COL-39): the elements of the region that draw the landing, once Svelte has drawn the state
const lines = (table: Table) => {
  flushSync();
  return region(table).querySelectorAll('div.sdt-drop-line[aria-hidden="true"]')
    .length;
};

describe("the marks of a drag (COL-39)", () => {
  // A drag of the grip of `from`, pointer 1; a move of it over `cell`
  function drag(table: Table, from: string) {
    const held = gripOf(table, from);
    stubPoint();
    held.grip.dispatchEvent(pointer("pointerdown"));
    return {
      ...held,
      move(cell: Element[] | Element, init: { pointerId?: number } = {}) {
        if (Array.isArray(cell)) at = cell;
        else over(cell);
        held.grip.dispatchEvent(
          pointer("pointermove", { clientX: 31, clientY: 17, ...init }),
        );
      },
    };
  }

  it.each([
    ["Name", "Date", "header", { Name: SOURCE, Date: END }],
    ["Date", "Name", "header", { Date: SOURCE, Name: START }],
    ["Name", "Date", "body", { Name: SOURCE, Date: END }],
  ] as const)(
    "%s's grip moved over %s's %s cell marks the dragged column, and the landing at its end edge when it moves later, its start edge when earlier",
    (from, to, kind, expected) => {
      const table = mount();
      const held = drag(table, from);
      held.move(kind === "body" ? bodyCell(table, to) : headerCell(table, to));
      expect(marks(table)).toEqual(expected);
      expect(lines(table)).toBe(1);
      expect(table.oncolumnstate).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["its own header cell", (t: Table) => [headerCell(t, "Name")]],
    ["nothing", () => []],
    [
      "the table's caption",
      (t: Table) => [t.container.querySelector("caption")!],
    ],
  ])(
    "a move over %s after a move over Date takes the landing mark off and leaves the dragged one",
    (_, cells) => {
      const table = mount();
      const held = drag(table, "Name");
      held.move(headerCell(table, "Date"));
      expect(marks(table)).toEqual({ Name: SOURCE, Date: END });
      expect(lines(table)).toBe(1);
      held.move(cells(table));
      expect(marks(table)).toEqual({ Name: SOURCE });
      expect(lines(table)).toBe(0);
    },
  );

  it("a move of another pointer changes no mark", () => {
    const table = mount();
    const held = drag(table, "Name");
    held.move(headerCell(table, "Date"));
    held.move(headerCell(table, "Code"), { pointerId: 2 });
    expect(marks(table)).toEqual({ Name: SOURCE, Date: END });
    expect(lines(table)).toBe(1);
  });

  it("a move with no drag marks nothing", () => {
    const table = mount();
    const name = gripOf(table, "Name");
    stubPoint();
    over(headerCell(table, "Date"));
    name.grip.dispatchEvent(pointer("pointermove"));
    expect(marks(table)).toEqual({});
    expect(lines(table)).toBe(0);
  });

  it("a scroll of the table's region reads the last point again, and moves the landing mark to the cell now there", () => {
    const table = mount();
    const held = drag(table, "Name");
    held.move(headerCell(table, "Date"));
    expect(marks(table)).toEqual({ Name: SOURCE, Date: END });
    // The region scrolls under the still pointer: another cell is at the point now
    over(headerCell(table, "Code"));
    region(table).dispatchEvent(new Event("scroll"));
    expect(elementsFromPoint).toHaveBeenLastCalledWith(31, 17);
    expect(marks(table)).toEqual({ Name: SOURCE, Code: END });
    expect(lines(table)).toBe(1);
  });

  it("a scroll of the window or the document moves nothing: the table holds no listener there (FOOT-02)", () => {
    const table = mount();
    const held = drag(table, "Name");
    held.move(headerCell(table, "Date"));
    over(headerCell(table, "Code"));
    window.dispatchEvent(new Event("scroll"));
    document.dispatchEvent(new Event("scroll", { bubbles: true }));
    expect(marks(table)).toEqual({ Name: SOURCE, Date: END });
  });

  it("a scroll of the region with no drag marks nothing", () => {
    const table = mount();
    stubPoint();
    over(headerCell(table, "Date"));
    region(table).dispatchEvent(new Event("scroll"));
    expect(marks(table)).toEqual({});
  });

  it.each([
    [
      "a release",
      (h: ReturnType<typeof drag>) =>
        h.grip.dispatchEvent(pointer("pointerup")),
    ],
    [
      "pointercancel",
      (h: ReturnType<typeof drag>) =>
        h.grip.dispatchEvent(pointer("pointercancel")),
    ],
    [
      "lostpointercapture",
      (h: ReturnType<typeof drag>) =>
        h.grip.dispatchEvent(pointer("lostpointercapture")),
    ],
    [
      "Escape",
      (h: ReturnType<typeof drag>) =>
        h.grip.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        ),
    ],
  ])(
    "%s clears both marks, and a move of the same pointer after it marks nothing",
    (_, end) => {
      const table = mount();
      const held = drag(table, "Name");
      held.move(headerCell(table, "Date"));
      expect(marks(table)).toEqual({ Name: SOURCE, Date: END });
      // The grip is drawn through its class, the held grip's grabbing cursor through a second, which every end takes off
      expect([...held.grip.classList].sort()).toEqual([
        "sdt-grip",
        "sdt-grip-held",
      ]);
      expect(lines(table)).toBe(1);
      end(held);
      expect(marks(table)).toEqual({});
      expect(lines(table)).toBe(0);
      expect([...held.grip.classList]).toEqual(["sdt-grip"]);
      held.move(headerCell(table, "Date"));
      expect(marks(table)).toEqual({});
    },
  );

  it("a scroll of the region before the first move reads the press's point, not the last drag's", () => {
    const table = mount();
    const first = drag(table, "Name");
    first.move(headerCell(table, "Date"));
    first.grip.dispatchEvent(pointer("pointercancel"));
    const next = gripOf(table, "Code");
    next.grip.dispatchEvent(
      pointer("pointerdown", { clientX: 47, clientY: 9 }),
    );
    // Under the press is Code's own header cell, which shows no landing mark
    over(headerCell(table, "Code"));
    region(table).dispatchEvent(new Event("scroll"));
    expect(elementsFromPoint).toHaveBeenLastCalledWith(47, 9);
    expect(marks(table)).toEqual({ Code: SOURCE });
  });

  it("a column hidden by the application during the drag clears both marks, Date's too", async () => {
    const table = mount();
    const held = drag(table, "Name");
    held.move(headerCell(table, "Date"));
    expect(marks(table)).toEqual({ Name: SOURCE, Date: END });
    expect(lines(table)).toBe(1);
    await table.rerender({ columnState: { hidden: ["name"] } });
    expect(marks(table)).toEqual({});
    expect(lines(table)).toBe(0);
  });

  it("the column under the pointer hidden by the application during the drag: no landing mark and no line, nothing thrown", async () => {
    const table = mount();
    const held = drag(table, "Name");
    held.move(headerCell(table, "Date"));
    expect(lines(table)).toBe(1);
    // Only the place is written on the line; its look is the stylesheet's, so without it no line is drawn
    const line = region(table).querySelector<HTMLElement>(".sdt-drop-line")!;
    expect([...line.style].sort()).toEqual(["height", "left", "top"]);
    await table.rerender({ columnState: { hidden: ["date"] } });
    expect(marks(table)).toEqual({ Name: SOURCE });
    expect(lines(table)).toBe(0);
  });

  it("oncolumnstate removed during the drag clears both marks, and a table given it again starts a drag with none", async () => {
    const table = mount();
    const held = drag(table, "Name");
    held.move(headerCell(table, "Date"));
    expect(marks(table)).toEqual({ Name: SOURCE, Date: END });
    await table.rerender({ oncolumnstate: undefined });
    expect(marks(table)).toEqual({});
    await table.rerender({ oncolumnstate: vi.fn() });
    // The next drag, of Code by the pointer 4, marks only its own source and landing
    const next = gripOf(table, "Code");
    next.grip.dispatchEvent(pointer("pointerdown", { pointerId: 4 }));
    over(headerCell(table, "Date"));
    next.grip.dispatchEvent(pointer("pointermove", { pointerId: 4 }));
    expect(marks(table)).toEqual({ Code: SOURCE, Date: END });
  });

  it("the next drag after an end marks afresh: none of the earlier drag's marks stay", () => {
    const table = mount();
    const first = drag(table, "Name");
    first.move(headerCell(table, "Date"));
    first.grip.dispatchEvent(pointer("pointercancel"));
    const next = gripOf(table, "Code");
    next.grip.dispatchEvent(pointer("pointerdown", { pointerId: 4 }));
    over(headerCell(table, "Date"));
    next.grip.dispatchEvent(pointer("pointermove", { pointerId: 4 }));
    expect(marks(table)).toEqual({ Code: SOURCE, Date: END });
  });
});

// The drop line's place (COL-39): one line at the landing edge over the table's full height, its centre inside the
// table and not under the sticky columns. The simulated DOM lays nothing out, so a row gives the header cells (40 px
// tall), the table and the region the boxes a browser would, in viewport px. The region's box starts at (10, 20), its
// border is (2, 3) wide and it is scrolled by 5 down and 7 towards the inline end, which is scrollLeft 7 in LTR and -7
// in RTL; the table is 200 px tall from y 50. The line is placed in the region's scrolled padding box by its left (its
// centre less half its 3 px border): a centre c is at left c - 1.5 - 10 + scrollLeft - 2, and every line's top is
// 50 - 20 + 5 - 3. The drawn line: columns-marks.spec.ts. A fourth column, Id, follows Date
describe("the drop line's place (COL-39)", () => {
  const stub = (element: Element, left: number, right: number, top = 0) => {
    const height = top === 0 ? 40 : 200;
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
      ...{ left, right, top, bottom: top + height, x: left, y: top },
      ...{ width: right - left, height, toJSON: () => ({}) },
    });
  };
  type Cells = Record<string, readonly [number, number]>;
  // Name, Code and Date in a row from the table's start; the table spans x 20 to 400 (LTR) or 410 (RTL)
  const LTR: Cells = { Name: [30, 130], Code: [130, 230], Date: [230, 330] };
  const RTL: Cells = { Name: [300, 400], Code: [200, 300], Date: [100, 200] };
  type Options = {
    span?: readonly number[];
    sticky?: readonly string[];
    // The region's width in its own px, where the application scales it
    own?: number;
    // The table's place and height in the region, in the region's own px
    at?: readonly [top: number, height: number];
  };
  // The line's place, `from`'s grip held over `to`'s header cell, with the columns of `sticky` sticky
  function place(
    dir: "ltr" | "rtl",
    cells: Cells,
    [from, to]: readonly [string, string],
    {
      span = [20, dir === "ltr" ? 400 : 410],
      sticky = [],
      own = 990,
      at = [32, 200],
    }: Options = {},
  ) {
    const table = mount({
      columns: [
        ...columns,
        { id: "id", label: "Id", value: ({ row }: { row: Item }) => row.id },
      ].map((c) => ({ ...c, sticky: sticky.includes(c.id) })),
    });
    table.container.setAttribute("dir", dir);
    const area = region(table);
    stub(area, 10, 1000, 20);
    const scrollLeft = dir === "ltr" ? 7 : -7;
    const offsets = {
      ...{ scrollLeft, scrollTop: 5, clientLeft: 2, clientTop: 3 },
      offsetWidth: own,
    };
    for (const [key, value] of Object.entries(offsets))
      Object.defineProperty(area, key, { get: () => value, set() {} });
    const element = table.container.querySelector("table")!;
    stub(element, span[0], span[1], 50);
    Object.defineProperty(element, "offsetTop", { get: () => at[0] });
    Object.defineProperty(element, "offsetHeight", { get: () => at[1] });
    for (const [label, [left, right]] of Object.entries(cells))
      stub(headerCell(table, label), left, right);
    const held = gripOf(table, from);
    stubPoint();
    held.grip.dispatchEvent(pointer("pointerdown"));
    over(headerCell(table, to));
    held.grip.dispatchEvent(pointer("pointermove", { clientX: 31 }));
    flushSync();
    const { left, top, height } =
      area.querySelector<HTMLElement>(".sdt-drop-line")!.style;
    return { left, top, height };
  }
  // The line whose centre is at `centre`
  const expected = (dir: "ltr" | "rtl", centre: number) => {
    const left = centre - 1.5 - 10 + (dir === "ltr" ? 7 : -7) - 2;
    return { left: `${String(left)}px`, top: "32px", height: "200px" };
  };

  it.each([
    ["LTR", "Name", "Date", "Date's end edge, its right", "ltr", LTR, 330],
    ["LTR", "Date", "Name", "Name's start edge, its left", "ltr", LTR, 30],
    ["RTL", "Name", "Date", "Date's end edge, its left", "rtl", RTL, 100],
    ["RTL", "Date", "Name", "Name's start edge, its right", "rtl", RTL, 400],
  ] as const)(
    "%s, %s's grip over %s's header cell: the line's centre at %s, its top and height the table's",
    (_, from, to, __, dir, cells, centre) => {
      expect(place(dir, cells, [from, to])).toEqual(expected(dir, centre));
    },
  );

  // The region 990 px wide on the screen is 495 of its own px: the boxes count half, its scroll and border as they are
  it("inside an element the application scales by 2: the line's place in the region's own px", () => {
    expect(
      place("ltr", LTR, ["Name", "Date"], { own: 495, at: [17, 100] }),
    ).toEqual({
      left: `${String((330 - 1.5 - 10) / 2 + 7 - 2)}px`,
      top: "17px",
      height: "100px",
    });
  });

  // The table as wide as Name, Code and Date: the landing edge is the table's own, and the centre stays 1.5 px inside
  it.each([
    ["LTR", "Name", "Date", "ltr", LTR, [30, 330], 328.5],
    ["LTR", "Date", "Name", "ltr", LTR, [30, 330], 31.5],
    ["RTL", "Name", "Date", "rtl", RTL, [100, 400], 101.5],
    ["RTL", "Date", "Name", "rtl", RTL, [100, 400], 398.5],
  ] as const)(
    "%s, %s's grip over %s, the table's edge the landing edge: the line's centre 1.5 px inside the table",
    (_, from, to, dir, cells, span, centre) => {
      const line = place(dir, cells, [from, to], { span });
      expect(line).toEqual(expected(dir, centre));
    },
  );

  // The region scrolled so a landing edge lies under the sticky columns: the line shows at their end instead (STK-07)
  it.each([
    ["LTR", ["name"], "Date", "Code", "ltr", { ...LTR, Code: [90, 190] }, 130],
    ["RTL", ["name"], "Date", "Code", "rtl", { ...RTL, Code: [250, 350] }, 300],
    [
      "LTR",
      ["name", "code"],
      "Id",
      "Date",
      "ltr",
      { ...LTR, Date: [200, 300] },
      230,
    ],
    ["LTR", ["name"], "Code", "Date", "ltr", LTR, 330],
  ] as const)(
    "%s, %j sticky, %s's grip over %s's header cell: the line at the landing edge, or the sticky columns' end it lies under",
    (_, sticky, from, to, dir, cells, centre) => {
      expect(place(dir, cells, [from, to], { sticky })).toEqual(
        expected(dir, centre),
      );
    },
  );
});

// The edge scroll of a drag (COL-47; the scrolling itself: columns-scroll.spec.ts), its loop and the band it reads
// in the simulated DOM, which lays nothing out and draws no frames: a row gives the boxes a browser would, in viewport
// px, runs each frame itself at the time it names, and records the scrolls asked for. The viewport is 1024 x 768. The
// region's box is x 100 to 700 (600 px, no border) and y 40 to 300; the table spans x 0 to 1000 and y 50 to 250. So
// the band is x 100 to 700, y 50 to 250, and its zones are the 50 px inside each inline edge. At 40 px into a zone
// (depth 0.8) a step is 900 px/s x 0.8 x the ramp (time in the zone / 400 ms, at most 1) x the frame (at most 50 ms):
// frames at 0, 50 and 100 ms give 0, 4.5 and 9 px, then a 400 ms gap (counted as 50, past the ramp) 36 px, scrolled
// as whole pixels
describe("the edge scroll of a drag (COL-47)", () => {
  type Box = { left: number; right: number; top: number; bottom: number };
  const box = (element: Element, { left, right, top, bottom }: Box) =>
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
      ...{ left, right, top, bottom, x: left, y: top },
      ...{ width: right - left, height: bottom - top, toJSON: () => ({}) },
    });
  const define = (target: object, key: string, get: () => number) =>
    Object.defineProperty(target, key, { configurable: true, get });

  // The frames asked for and not yet run or cancelled, by their id
  let frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  const cancelled: number[] = [];
  afterEach(() => {
    frames = new Map();
    nextFrame = 0;
    cancelled.length = 0;
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document.documentElement, "clientWidth");
    Reflect.deleteProperty(document.documentElement, "clientHeight");
  });
  // Runs the frames asked for so far at `now`
  function frame(now: number) {
    const due = [...frames];
    frames = new Map();
    for (const [, run] of due) run(now);
  }

  type Options = {
    sticky?: readonly string[];
    flow?: boolean;
    dir?: "ltr" | "rtl";
    area?: Box & { clientLeft?: number; clientWidth?: number };
    span?: Box;
    // The scroller's furthest scroll: a scroll past it stops there
    end?: number;
  };
  function scroller({
    sticky = [],
    flow = false,
    dir = "ltr",
    area = { left: 100, right: 700, top: 40, bottom: 300 },
    span = { left: 0, right: 1000, top: 50, bottom: 250 },
    end = 1000,
  }: Options = {}) {
    stubView(
      "requestAnimationFrame",
      vi.fn((run: FrameRequestCallback) => {
        frames.set(++nextFrame, run);
        return nextFrame;
      }),
    );
    stubView(
      "cancelAnimationFrame",
      vi.fn((id: number) => {
        cancelled.push(id);
        frames.delete(id);
      }),
    );
    define(document.documentElement, "clientWidth", () => 1024);
    define(document.documentElement, "clientHeight", () => 768);
    const table = mount({
      columns: columns.map((c) => ({ ...c, sticky: sticky.includes(c.id) })),
      stickyHeader: flow,
    });
    table.container.setAttribute("dir", dir);
    const element = region(table);
    box(element, area);
    define(element, "clientLeft", () => area.clientLeft ?? 0);
    define(element, "clientWidth", () => area.clientWidth ?? 600);
    define(element, "clientHeight", () => area.bottom - area.top);
    let position = 0;
    const scrollTo = ({ left }: ScrollToOptions) => {
      position = Math.min(Math.max(position + (left ?? 0), -end), end);
    };
    define(element, "scrollLeft", () => position);
    const regionScroll = vi.fn(scrollTo);
    Object.assign(element, { scrollBy: regionScroll });
    // Stubbed first so that unstubAllGlobals restores the original after the getter below replaces it
    vi.stubGlobal("scrollX", 0);
    define(window, "scrollX", () => position);
    const pageScroll = vi.fn(scrollTo);
    vi.stubGlobal("scrollBy", pageScroll);
    box(table.container.querySelector("table")!, span);
    // Date's grip: a sticky column has none
    const held = gripOf(table, "Date");
    stubPoint();
    const at = (type: string, x: number, y = 150) =>
      held.grip.dispatchEvent(pointer(type, { clientX: x, clientY: y }));
    return {
      table,
      held,
      press: (x: number, y?: number) => at("pointerdown", x, y),
      move: (x: number, y?: number) => at("pointermove", x, y),
      drop: (x: number) => at("pointerup", x),
      // The scrolls asked of the region and of the document, by their left; the document's without the one that
      // brings the focused grip clear (STK-08), which names a top too: the table has a box here, the grip none
      scrolls: () => regionScroll.mock.calls.map(([step]) => step),
      pageScrolls: () =>
        pageScroll.mock.calls
          .map(([step]) => step)
          .filter((step) => !("top" in step)),
    };
  }
  const steps = (...lefts: number[]) =>
    lefts.map((left) => ({ left, behavior: "instant" }));
  // The frames from 1000 ms (two 50 ms ones, then a 400 ms gap) that a pointer 40 px into a zone scrolls by 0, 4, 9, 36
  const ramp = (start = 1000) => {
    for (const now of [0, 50, 100, 500]) frame(start + now);
  };

  it("a press in the middle and a move 40 px into the end zone: a frame loop scrolls the region on the ramp, by whole pixels", () => {
    const drag = scroller();
    drag.press(400);
    expect(frames.size).toBe(0);
    drag.move(690);
    expect(frames.size).toBe(1);
    ramp();
    expect(drag.scrolls()).toEqual(steps(4, 9, 36));
    // The loop runs on, and the document is not scrolled
    expect(frames.size).toBe(1);
    expect(drag.pageScrolls()).toEqual([]);
  });

  it("a frame's own length counts: after the ramp, 16 ms frames scroll 11.52 px each", () => {
    const drag = scroller();
    drag.press(400);
    drag.move(690);
    for (const now of [1000, 1400, 1416, 1432]) frame(now);
    expect(drag.scrolls()).toEqual(steps(36, 11, 12));
  });

  it("the table unmounted while the loop runs: its frame is cancelled, and the stale one runs without a throw or a next frame", () => {
    const drag = scroller();
    drag.press(400);
    drag.move(690);
    const [running] = frames.keys();
    const run = frames.get(running)!;
    drag.table.unmount();
    expect(cancelled).toContain(running);
    expect(frames.size).toBe(0);
    run(1050);
    expect(frames.size).toBe(0);
  });

  it("40 px into the start zone, the loop scrolls towards the start", () => {
    const drag = scroller();
    drag.press(400);
    drag.move(110);
    ramp();
    expect(drag.scrolls()).toEqual(steps(-4, -9, -36));
  });

  it("a second move in the zone while the loop runs asks for no second loop", () => {
    const drag = scroller();
    drag.press(400);
    drag.move(690);
    drag.move(695);
    expect(frames.size).toBe(1);
  });

  it("a press in a zone does not arm it: moves in the zone scroll nothing until the pointer has left the zones", () => {
    const drag = scroller();
    drag.press(690);
    drag.move(690);
    drag.move(695);
    expect(frames.size).toBe(0);
    drag.move(400);
    expect(frames.size).toBe(0);
    drag.move(690);
    expect(frames.size).toBe(1);
  });

  it("the pointer leaving the zone stops the loop at its next frame", () => {
    const drag = scroller();
    drag.press(400);
    drag.move(690);
    frame(1000);
    frame(1050);
    drag.move(400);
    frame(1100);
    expect(frames.size).toBe(0);
    expect(drag.scrolls()).toEqual(steps(4));
  });

  it.each([
    ["a drop", (drag: ReturnType<typeof scroller>) => drag.drop(690)],
    [
      "a cancelled pointer",
      (drag: ReturnType<typeof scroller>) =>
        drag.held.grip.dispatchEvent(pointer("pointercancel")),
    ],
  ])("%s cancels the loop's frame", (_, end) => {
    const drag = scroller();
    drag.press(400);
    drag.move(690);
    frame(1000);
    const [running] = frames.keys();
    end(drag);
    expect(cancelled).toContain(running);
    expect(frames.size).toBe(0);
  });

  it("a frame that finds the drag gone asks for no next frame", () => {
    const drag = scroller();
    drag.press(400);
    drag.move(690);
    const [run] = frames.values();
    drag.drop(690);
    run(1000);
    expect(frames.size).toBe(0);
  });

  it("at the scroller's end the loop stops; the next move in the zone starts it again, from the ramp's start", () => {
    const drag = scroller({ end: 4 });
    drag.press(400);
    drag.move(690);
    ramp();
    // 4 px reach the end; the 9 px scroll moves nothing, so the loop stops there
    expect(drag.scrolls()).toEqual(steps(4, 9));
    expect(frames.size).toBe(0);
    drag.move(110);
    expect(frames.size).toBe(1);
    ramp(2000);
    expect(drag.scrolls()).toEqual(steps(4, 9, -4, -9, -36));
  });

  it("the loop's own scrolls of the region do not read the point again (the region's scroll event does)", () => {
    const drag = scroller();
    drag.press(400);
    drag.move(690);
    const reads = elementsFromPoint.mock.calls.length;
    ramp();
    expect(drag.scrolls()).toHaveLength(3);
    expect(elementsFromPoint.mock.calls.length).toBe(reads);
  });

  // The band's edges: each row a pointer where the right band has a zone (the sign of the scrolls) or none (0), and a
  // band read wrongly would differ; the step's size is drag.test.ts's and the ramp rows' above
  const wide = {
    area: { left: -50, right: 1200, top: 40, bottom: 300, clientWidth: 1250 },
    span: { left: -100, right: 1500, top: 50, bottom: 250 },
  };
  const bordered = {
    area: { left: 100, right: 720, top: 40, bottom: 300, clientLeft: 10 },
  };
  const tall = {
    area: { left: 100, right: 700, top: -20, bottom: 900 },
    span: { left: 0, right: 1000, top: -100, bottom: 2000 },
  };
  const narrow = { span: { left: 200, right: 500, top: 50, bottom: 250 } };
  it.each(
    (
      [
        [
          "a region wider than the viewport, near the viewport's end",
          wide,
          1000,
          150,
          1,
        ],
        [
          "a region wider than the viewport, near the viewport's start",
          wide,
          30,
          150,
          -1,
        ],
        [
          "a region with a 10 px border, inside its start border's zone",
          bordered,
          150,
          150,
          -1,
        ],
        [
          "a region with a 10 px border, in its end zone",
          bordered,
          700,
          150,
          1,
        ],
        [
          "a region with a 10 px border, before its end zone",
          bordered,
          655,
          150,
          0,
        ],
        // The zone ends at the inner end (left + clientWidth, 710), not the outer box (720): there x 670 is outside it
        [
          "a region with a 10 px border, in its end zone by the inner end",
          bordered,
          670,
          150,
          1,
        ],
        [
          "a region taller than the viewport, 8 px above its bottom",
          tall,
          690,
          760,
          1,
        ],
        [
          "a region taller than the viewport, below its bottom",
          tall,
          690,
          770,
          0,
        ],
        [
          "a region taller than the viewport, above the viewport",
          tall,
          690,
          -10,
          0,
        ],
        ["the region's top above the table's: between them", {}, 690, 45, 0],
        [
          "a table narrower than the region, in the table's end zone",
          narrow,
          490,
          150,
          1,
        ],
        [
          "a table narrower than the region, in the table's start zone",
          narrow,
          210,
          150,
          -1,
        ],
        [
          "a table narrower than the region, below the table",
          narrow,
          600,
          260,
          0,
        ],
      ] as const
    ).map(
      ([name, options, x, y, sign]) => [name, x, y, sign, options] as const,
    ),
  )("%s (x %d, y %d): scrolls of sign %d", (_, x, y, sign, options) => {
    const drag = scroller(options);
    drag.press(400, 150);
    drag.move(x, y);
    ramp();
    const moved = drag.scrolls().map(({ left }) => Math.sign(left ?? 0));
    expect(moved).toEqual(sign === 0 ? [] : [sign, sign, sign]);
  });

  it.each([
    ["LTR: the band starts at the sticky header cell's end", "ltr", 260, -1],
    ["RTL: the band ends at the sticky header cell's start", "rtl", 540, 1],
  ] as const)("%s", (_, dir, x, sign) => {
    const drag = scroller({ sticky: ["name"], dir });
    const cell = headerCell(drag.table, "Name");
    box(
      cell,
      dir === "ltr"
        ? { left: 100, right: 250, top: 50, bottom: 90 }
        : { left: 550, right: 700, top: 50, bottom: 90 },
    );
    drag.press(400);
    drag.move(x);
    ramp();
    // Not the scroll that brings the focused grip clear of the sticky column (STK-08), which names a top too
    const moved = drag
      .scrolls()
      .filter((step) => !("top" in step))
      .map(({ left }) => Math.sign(left ?? 0));
    expect(moved).toEqual([sign, sign, sign]);
  });

  // In flow (a sticky header) the scroller is the document: the band is the viewport cut to the table, and the page
  // scrolls only while the table reaches past the viewport on the side it scrolls to
  describe("in flow", () => {
    it("the table past the viewport's end: the document scrolls, the landing is read again after each scroll", () => {
      const drag = scroller({
        flow: true,
        span: { left: 0, right: 1500, top: 50, bottom: 250 },
      });
      drag.press(400);
      drag.move(1014);
      const reads = elementsFromPoint.mock.calls.length;
      ramp();
      expect(drag.pageScrolls()).toEqual(steps(4, 9, 36));
      expect(drag.scrolls()).toEqual([]);
      expect(elementsFromPoint.mock.calls.length).toBe(reads + 3);
      expect(elementsFromPoint).toHaveBeenLastCalledWith(1014, 150);
    });

    it("the table past the viewport's start: the document scrolls towards the start", () => {
      const drag = scroller({
        flow: true,
        span: { left: -500, right: 900, top: 50, bottom: 250 },
      });
      drag.press(400);
      drag.move(10);
      ramp();
      expect(drag.pageScrolls()).toEqual(steps(-4, -9, -36));
    });

    it.each([
      ["the end", { left: 0, right: 1024, top: 50, bottom: 250 }, 1014],
      ["the start", { left: 0, right: 1500, top: 50, bottom: 250 }, 10],
    ])(
      "the table not past the viewport at %s: nothing scrolls and the loop stops",
      (_, span, x) => {
        const drag = scroller({ flow: true, span });
        drag.press(400);
        drag.move(x);
        ramp();
        expect(drag.pageScrolls()).toEqual([]);
        expect(frames.size).toBe(0);
      },
    );

    it("the band is the viewport's height cut to the table, whatever the region's box", () => {
      const drag = scroller({
        flow: true,
        area: { left: 300, right: 400, top: 300, bottom: 400 },
        span: { left: 0, right: 1500, top: -100, bottom: 2000 },
      });
      drag.press(500, 10);
      drag.move(1014, 760);
      ramp();
      expect(drag.pageScrolls()).toHaveLength(3);
      drag.move(1014, 770);
      frame(2000);
      expect(frames.size).toBe(0);
    });
  });
});
