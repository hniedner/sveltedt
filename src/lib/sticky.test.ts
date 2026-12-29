import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import PanelTable from "../../test/PanelTable.svelte";
import FooterTable from "../../test/FooterTable.svelte";
import DataTable from "./DataTable.svelte";
import { stubView } from "../../test/view-stub.ts";
import { clearance, offsetsOf } from "./sticky.ts";
import type { DataTableColumn, DataTableProps } from "./types.ts";

// The sticky statements' examples at the component layer: r1 Beta and r2 alpha, the columns Name, Code and Date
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

function mount(props: Props = {}, target?: HTMLElement) {
  return render(DataTable<Item>, {
    target,
    props: {
      rows: [r1, r2],
      columns,
      getRowId: ({ row }: { row: Item }) => row.id,
      caption: "Orders",
      regionLabel: "Orders table",
      ...props,
    },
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

// STK-08's distance for scrollBy: the room a control must lie in is the band (physical px); the start side wins where
// the control is larger than the room. The browser rows of STK-08 own the behaviour; these rows state the arithmetic
// on both axes and both directions
describe("clearance", () => {
  const band = { top: 48, bottom: 800, left: 300, right: 1280 };
  const box = (top: number, bottom: number, left: number, right: number) => ({
    top,
    bottom,
    left,
    right,
  });

  it("is nothing for a box inside the band", () => {
    expect(clearance(box(100, 140, 400, 500), band, false)).toEqual({
      x: 0,
      y: 0,
    });
    expect(clearance(box(100, 140, 400, 500), band, true)).toEqual({
      x: 0,
      y: 0,
    });
  });

  it.each([
    ["under the top", box(20, 60, 400, 500), -28],
    ["past the bottom", box(780, 830, 400, 500), 30],
    [
      "taller than the band with its top inside: the top wins",
      box(100, 900, 400, 500),
      52,
    ],
    [
      "taller than the band with its top under the top: the top wins",
      box(0, 900, 400, 500),
      -48,
    ],
  ])("moves a box %s on the block axis, whatever the direction", (_, at, y) => {
    expect(clearance(at, band, false)).toEqual({ x: 0, y });
    expect(clearance(at, band, true)).toEqual({ x: 0, y });
  });

  it.each([
    ["before the left edge", box(100, 140, 250, 350), -50],
    ["past the right edge", box(100, 140, 1200, 1330), 50],
    [
      "wider than the band with its left inside: the left wins",
      box(100, 140, 400, 1500),
      100,
    ],
    [
      "wider than the band with its left before the edge: the left wins",
      box(100, 140, 100, 1500),
      -200,
    ],
  ])("moves a box %s on the inline axis, left to right", (_, at, x) => {
    expect(clearance(at, band, false)).toEqual({ x, y: 0 });
  });

  it.each([
    ["past the right edge", box(100, 140, 1000, 1300), 20],
    ["before the left edge", box(100, 140, 250, 900), -50],
    [
      "wider than the band with its right inside: the right wins",
      box(100, 140, 100, 1200),
      -80,
    ],
    [
      "wider than the band with its right past the edge: the right wins",
      box(100, 140, 100, 1500),
      220,
    ],
  ])("moves a box %s on the inline axis, right to left", (_, at, x) => {
    expect(clearance(at, band, true)).toEqual({ x, y: 0 });
  });

  // WebKit scrolls by whole px and drops a fraction: a distance rounded toward zero leaves the control (and its ring)
  // short of the band by that fraction
  it.each([
    ["past the right edge", box(100, 140, 1200, 1280.69), false, 1, 0],
    ["before the left edge", box(100, 140, 299.7, 400), false, -1, 0],
    [
      "past the right edge, right to left",
      box(100, 140, 1200, 1280.25),
      true,
      1,
      0,
    ],
    ["under the top", box(47.5, 90, 400, 500), false, 0, -1],
    ["past the bottom", box(700, 800.3, 400, 500), false, 0, 1],
    [
      "wider than the band with its left inside: the left stays inside",
      box(100, 140, 302.5, 1500),
      false,
      2,
      0,
    ],
  ])("rounds a fraction of a px outward, for a box %s", (_, at, rtl, x, y) => {
    expect(clearance(at, band, rtl)).toEqual({ x, y });
  });

  it("works out the two axes apart", () => {
    expect(clearance(box(20, 60, 250, 350), band, false)).toEqual({
      x: -50,
      y: -28,
    });
  });
});

// @spec("STK-08")
describe("STK-08 in a simulated DOM without layout (jsdom, where an adopter's unit tests run)", () => {
  it("a key, then Name's sort button focused, then two frames: no error is reported and nothing scrolls", async () => {
    // jsdom has scrollBy on the window only, as a stub that reports "not implemented"; one recorder stands in for both,
    // so a scroll of the region (the path without `stickyHeader`) is read too
    const scrollBy = vi.fn();
    vi.spyOn(window, "scrollBy").mockImplementation(scrollBy);
    Object.defineProperty(Element.prototype, "scrollBy", {
      value: scrollBy,
      configurable: true,
    });
    onTestFinished(() => {
      Reflect.deleteProperty(Element.prototype, "scrollBy");
      vi.restoreAllMocks();
    });
    mount({
      columns: [
        { ...column("name", "Name"), sticky: true, sortable: ["asc"] },
        column("code", "Code"),
      ],
      onsort: () => undefined,
    });
    const button = screen.getByRole("button", { name: /^Name/ });
    await fireEvent.keyDown(button, { key: "Shift" });
    button.focus();
    expect(document.activeElement).toBe(button);
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done)),
    );
    expect(errors()).toEqual([]);
    expect(scrollBy).not.toHaveBeenCalled();
  });
});

// @spec("STK-07")
describe("STK-07 in jsdom", () => {
  it("draws a sticky column given second first", () => {
    mount({
      columns: [
        column("name", "Name"),
        { ...column("code", "Code"), sticky: true },
      ],
    });
    expect(
      screen.getAllByRole("columnheader").map((cell) => cell.textContent),
    ).toEqual(["Code", "Name"]);
  });
});

// @spec("STK-04")
describe("STK-04 in an engine that lacks one of the two APIs the fit needs", () => {
  // Each present one answers as a browser would, the media query matching: the header would stick if it were asked
  const observer = class {
    readonly #report: () => void;
    constructor(report: () => void) {
      this.#report = report;
    }
    observe(): void {
      this.#report();
    }
    disconnect(): void {}
  };
  const media = () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  it.each([
    ["ResizeObserver", "matchMedia", media],
    ["matchMedia", "ResizeObserver", observer],
  ] as const)(
    "without %s: the table shows, its header not stuck",
    (missing, name, stub) => {
      // The absent one is taken away here, not left to the simulated DOM's gaps: jsdom 31.1 added `matchMedia`
      vi.stubGlobal(missing, undefined);
      vi.stubGlobal(name, stub);
      onTestFinished(() => void vi.unstubAllGlobals());
      const { container } = mount({ stickyHeader: true, stickyTop: 48 });
      expect(container.querySelector("table.sdt-sticky-header")).not.toBeNull();
      expect(container.querySelector(".sdt-stuck")).toBeNull();
      expect(errors()).toEqual([]);
    },
  );
});

it("a sticky header whose window answers no media query, as WebKit's does once a popup is closed: no error, the header not stuck", () => {
  vi.stubGlobal("matchMedia", () => null);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly observe: () => void;
      constructor(report: () => void) {
        this.observe = report;
      }
      disconnect(): void {}
    },
  );
  onTestFinished(() => void vi.unstubAllGlobals());
  const { container } = mount({ stickyHeader: true });
  expect(container.querySelector(".sdt-stuck")).toBeNull();
  expect(errors()).toEqual([]);
});

// A popup that is closed, or a frame that is taken away, leaves its document without a window. The simulated DOM keeps
// it, so it is taken away here
describe("a table whose window is gone while it is mounted", () => {
  it.each(["region", true] as const)(
    "stickyHeader %j: another query, stickyTop and focus change without an error",
    async (stickyHeader) => {
      const shown = {
        columns: [column("name", "Name"), column("code", "Code")],
        stickyHeader,
        onsearch: () => undefined,
        search: "",
      };
      const { container, rerender } = mount(shown);
      const inner = document.defaultView;
      const gone = vi
        .spyOn(container.ownerDocument, "defaultView", "get")
        .mockReturnValue(null);
      onTestFinished(() => {
        gone.mockRestore();
      });
      expect(inner).not.toBeNull();
      await rerender({ ...shown, search: "b", stickyTop: 20 });
      await rerender({ ...shown, search: "", stickyTop: 0 });
      expect(gone).toHaveBeenCalled();
      expect(errors()).toEqual([]);
    },
  );
});

// @spec("STK-03")
// In both kinds of body cell: td, and th scope row (THEME-67), whose class lists the markup writes apart
describe.each([false, true])(
  "STK-03 in jsdom: the box column sticks whenever a column does, rowHeader %s",
  (rowHeader) => {
    it.each([
      ["no column sticky: no cell sticks", false, 0],
      [
        "Name sticky: the box and Name cells of the header and the 2 rows stick",
        true,
        6,
      ],
    ])("%s", (_, sticky, count) => {
      const { container } = mount({
        columns: [
          { ...column("name", "Name"), sticky, rowHeader },
          column("code", "Code"),
        ],
        selection: { isSelected: () => false, name: ({ row }) => row.name },
        onselectrow: () => {},
        onselectpage: () => {},
      });
      expect(container.querySelectorAll(".sdt-sticky")).toHaveLength(count);
    });
  },
);

// @spec("STK-19")
it("STK-19 in jsdom: with the box and details columns and a footer, Name sticky, those three cells stick in every row", () => {
  const { container } = render(FooterTable, {
    footers: { name: "Total" },
    extra: { name: { sticky: true } },
    withBox: true,
    withDetails: true,
  });
  const table = container.querySelector("table") as HTMLTableElement;
  // The header row, the 2 body rows and the footer row; per row, the box, details, Name, Code and Date cells
  expect(
    Array.from(table.rows, (row) =>
      Array.from(row.cells, (cell) => cell.classList.contains("sdt-sticky")),
    ),
  ).toEqual(Array(4).fill([true, true, true, false, false]));
});

// @spec("STK-08")
describe("STK-08's frame in jsdom, with a recorded requestAnimationFrame", () => {
  // The frames asked for and not yet run, by id
  function frames() {
    const queue = new Map<number, FrameRequestCallback>();
    let next = 0;
    stubView("requestAnimationFrame", (run: FrameRequestCallback) => {
      queue.set(++next, run);
      return next;
    });
    stubView("cancelAnimationFrame", (id: number) => queue.delete(id));
    onTestFinished(() => void vi.unstubAllGlobals());
    return queue;
  }
  const sticky = {
    columns: [
      { ...column("name", "Name"), sticky: true, sortable: ["asc"] as const },
      column("code", "Code"),
    ],
    onsort: () => undefined,
  };

  it("a second focus in the same frame cancels the first one's frame, so one frame waits", async () => {
    const queue = frames();
    mount(sticky);
    const button = screen.getByRole("button", { name: /^Name/ });
    await fireEvent.focusIn(button);
    await fireEvent.focusIn(button);
    expect(queue.size).toBe(1);
  });

  // An application's control inside the table's root (a panel's, say) stays under a fault and keeps focus: its frame
  // finds no table and does nothing
  it("an application control in the root focused, then the input turned invalid before the frame: the frame throws nothing", async () => {
    const queue = frames();
    const { rerender } = render(PanelTable<Item>, {
      rows: [r1, r2],
      getRowId: ({ row }: { row: Item }) => row.id,
      caption: "Orders",
      regionLabel: "Orders table",
      ...sticky,
    });
    const own = screen.getByRole("button", { name: "Own" });
    own.focus();
    await rerender({ caption: "" });
    expect(queue.size).toBe(1);
    expect(() => {
      for (const run of queue.values()) run(0);
    }).not.toThrow();
    expect(errors()).toEqual([
      "SvelteDT: captionEmpty: Table caption must not be empty.",
    ]);
  });
});

// @spec("STK-10")
describe("STK-10 in jsdom: the warning at mount", () => {
  // Written out, not read from stickyWarning: a text computed by the function under test would agree with any change
  const WARN =
    "SvelteDT: the sticky header cannot stick inside div#shell, whose overflow is not visible or clip.";
  it.each<[string, boolean, Props, string[]]>([
    ["names a clipping ancestor", true, { stickyHeader: true }, [WARN]],
    [
      "is not given without a clipping ancestor",
      false,
      { stickyHeader: true },
      [],
    ],
    ["is not given without stickyHeader", true, {}, []],
  ])("%s", (_, clips, props, lines) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const shell = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => {
      shell.remove();
      warn.mockRestore();
    });
    shell.id = "shell";
    if (clips) shell.style.overflow = "hidden";
    mount(props, shell);
    expect(warn.mock.calls.map(([line]): unknown => line)).toEqual(lines);
  });
  // A web component's shadow root holds the table: the walk goes on from the root to its host and the host's ancestors
  it.each<[string, "host" | "shell", string[]]>([
    [
      "names the clipping host",
      "host",
      [WARN.replace("div#shell", "div#host")],
    ],
    ["names a clipping ancestor of the host", "shell", [WARN]],
  ])("inside a shadow root, %s", (_, clipping, lines) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const shell = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => {
      shell.remove();
      warn.mockRestore();
    });
    shell.id = "shell";
    const host = shell.appendChild(document.createElement("div"));
    host.id = "host";
    (clipping === "host" ? host : shell).style.overflow = "hidden";
    const root = host.attachShadow({ mode: "open" });
    mount({ stickyHeader: true }, root as unknown as HTMLElement);
    expect(warn.mock.calls.map(([line]): unknown => line)).toEqual(lines);
  });
  // `html` is never named, and `body` is not while `html`'s overflow is visible: theirs goes to the viewport
  it.each([
    ["html", document.documentElement],
    ["body", document.body],
  ])("is not given for %s { overflow: hidden }", (_, element) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    onTestFinished(() => {
      element.style.removeProperty("overflow");
      warn.mockRestore();
    });
    element.style.overflow = "hidden";
    mount({ stickyHeader: true });
    expect(warn.mock.calls).toEqual([]);
  });
});

describe("the sticky cells' offsets", () => {
  // Two cells 150 px wide on the screen each, in a table 600 px wide there and `own` px by its own count
  const offsets = (own: number) => {
    const table = document.createElement("table");
    const row = table.insertRow();
    const cells = [row.insertCell(), row.insertCell()];
    Object.defineProperty(table, "offsetWidth", { value: own });
    for (const [element, width] of [
      [table, 600],
      ...cells.map((cell) => [cell, 150] as const),
    ] as const)
      vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
        width,
      } as DOMRect);
    const scroller = document.createElement("div");
    Object.defineProperty(scroller, "clientWidth", { value: 1000 });
    return offsetsOf(cells, scroller);
  };
  it("are in the table's own px, where the application scales it", () => {
    expect(offsets(600)).toEqual([0, 150]);
    expect(offsets(300)).toEqual([0, 75]);
    expect(offsets(1200)).toEqual([0, 300]);
  });
});
