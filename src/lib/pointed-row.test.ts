import { render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import { useConsoleErrors } from "../../test/console-spy.ts";
import DetailTable from "../../test/DetailTable.svelte";
import PointedRowHost from "../../test/PointedRowHost.svelte";
import type { DataTableProps, DataTableSelection } from "./types.ts";

// The row pointed at (#1802): what `onpointrow` is called with, and which row `pointedRow` marks. The simulated DOM
// moves no pointer, so a test sends the events a browser sends, in its order: out of the old element, over the new
// one, each naming the other, and a pointermove where the pointer itself moved. What only a browser decides is in
// site/browser/pointed-row.spec.ts: which events a layout change under a resting pointer brings, focus that a mouse
// press leaves (every focused element matches :focus-visible here), a nested table and the look
interface Item {
  id: string | number;
  name: string;
}
const r1: Item = { id: "r1", name: "Beta" };
const r2: Item = { id: "r2", name: "alpha" };
const r3: Item = { id: "r3", name: "gamma" };

type Props = Partial<DataTableProps<Item>>;
type Pointed = string | number | null;
const base = {
  rows: [r1, r2, r3],
  columns: [
    {
      id: "name",
      label: "Name",
      value: ({ row }: { row: Item }) => row.name,
    },
    {
      id: "code",
      label: "Code",
      value: ({ row }: { row: Item }) => `Code ${row.name}`,
    },
  ],
  getRowId: ({ row }: { row: Item }) => row.id,
  caption: "Orders",
  regionLabel: "Orders table",
  detailName: ({ row }: { row: Item }) => `Details for ${row.name}`,
  onexpand: () => {},
};
function mount(props: Props = {}) {
  const onpointrow = vi.fn<(rowId: Pointed) => void>();
  const view = render(DetailTable<Item>, { ...base, onpointrow, ...props });
  return {
    ...view,
    // Every call so far, each as its list of arguments
    calls: () => onpointrow.mock.calls,
  };
}
useConsoleErrors({ faultsOnly: true });

const cell = (text: string): HTMLElement =>
  screen.getByRole("cell", { name: text });
const detailsButton = (name: string): HTMLElement =>
  screen.getByRole("button", { name: `Details for ${name}` });
// Where the pointer is on the screen; every real move changes it
const place = { screenX: 0, screenY: 0 };
function send(
  type: string,
  target: Element,
  init: PointerEventInit = {},
): void {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      pointerType: "mouse",
      ...place,
      clientX: place.screenX,
      clientY: place.screenY,
      ...init,
    }),
  );
}
function cross(from: Element, to: Element, pointerType = "mouse"): void {
  send("pointerout", from, { relatedTarget: to, pointerType });
  send("pointerover", to, { relatedTarget: from, pointerType });
}
// The pointer goes from one element to another
async function move(
  from: Element,
  to: Element,
  pointerType = "mouse",
): Promise<void> {
  place.screenY += 40;
  cross(from, to, pointerType);
  send("pointermove", to, { movementY: 40, pointerType });
  await tick();
}
// The pointer moves inside the element it is on, along one axis
async function moveInside(on: Element, axis: "X" | "Y"): Promise<void> {
  place[`screen${axis}`] += 3;
  send("pointermove", on, { [`movement${axis}`]: 3 });
  await tick();
}
// The pointer rests, and the page moved so that another element is under it. WebKit sends a pointermove too after a
// scroll, at the place where the pointer already was
async function slide(
  from: Element,
  to: Element,
  withMove = false,
): Promise<void> {
  cross(from, to);
  if (withMove) send("pointermove", to);
  await tick();
}
async function focus(element: HTMLElement): Promise<void> {
  element.focus();
  await tick();
}
const outside = document.body;

describe("onpointrow, the pointer", () => {
  it.each(["mouse", "pen"])(
    "a %s is reported once as it enters a row, goes to the next and leaves, and not between the cells of a row",
    async (type) => {
      const { calls } = mount();
      await move(outside, cell("Beta"), type);
      expect(calls()).toEqual([["r1"]]);
      await move(cell("Beta"), cell("Code Beta"), type);
      await move(cell("Code Beta"), cell("alpha"), type);
      expect(calls()).toEqual([["r1"], ["r2"]]);
      await move(cell("alpha"), outside, type);
      expect(calls()).toEqual([["r1"], ["r2"], [null]]);
    },
  );

  // A browser runs what waits between the event of the row left and that of the row entered
  it("reports no null between two rows, also where the two events come apart", async () => {
    const { calls } = mount();
    await move(outside, cell("Beta"));
    send("pointerout", cell("Beta"), { relatedTarget: cell("alpha") });
    await tick();
    send("pointerover", cell("alpha"), { relatedTarget: cell("Beta") });
    await tick();
    expect(calls()).toEqual([["r1"], ["r2"]]);
  });

  it("a touch changes nothing, also while the mouse is on a row", async () => {
    const { calls } = mount();
    await move(outside, cell("alpha"), "touch");
    await move(cell("alpha"), outside, "touch");
    await move(outside, cell("Beta"));
    await move(outside, cell("alpha"), "touch");
    await move(cell("alpha"), outside, "touch");
    expect(calls()).toEqual([["r1"]]);
  });

  it("the header is no row", async () => {
    const { calls } = mount();
    await move(outside, cell("Beta"));
    await move(
      cell("Beta"),
      screen.getByRole("columnheader", { name: "Name" }),
    );
    expect(calls()).toEqual([["r1"], [null]]);
  });
});

describe("onpointrow, focus", () => {
  it("is called once as focus enters a row, goes to the next and leaves", async () => {
    const { calls } = mount();
    await focus(detailsButton("Beta"));
    expect(calls()).toEqual([["r1"]]);
    await focus(detailsButton("alpha"));
    expect(calls()).toEqual([["r1"], ["r2"]]);
    detailsButton("alpha").blur();
    await tick();
    expect(calls()).toEqual([["r1"], ["r2"], [null]]);
  });

  // The one element here that does not match :focus-visible is one without focus; a real mouse press is the browser
  // spec's
  it("a focus event on an element that does not match :focus-visible ends the row focus was in", async () => {
    const { calls } = mount();
    await focus(detailsButton("Beta"));
    cell("alpha").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await tick();
    expect(calls()).toEqual([["r1"], [null]]);
  });

  it("makes no second call for the pointer on the row it is in, whichever leaves first", async () => {
    const { calls } = mount();
    await focus(detailsButton("Beta"));
    await move(outside, cell("Beta"));
    detailsButton("Beta").blur();
    await tick();
    await focus(detailsButton("Beta"));
    await move(cell("Beta"), outside);
    expect(calls()).toEqual([["r1"]]);
  });
});

describe("onpointrow, the pointer on one row and focus in another", () => {
  it("reports the row of whichever moved last, for a move inside the row the pointer rests on too", async () => {
    const { calls } = mount();
    await move(outside, cell("Beta"));
    await focus(detailsButton("alpha"));
    expect(calls()).toEqual([["r1"], ["r2"]]);
    await focus(detailsButton("gamma"));
    expect(calls()).toEqual([["r1"], ["r2"], ["r3"]]);
    await moveInside(cell("Beta"), "X");
    expect(calls()).toEqual([["r1"], ["r2"], ["r3"], ["r1"]]);
    await focus(detailsButton("alpha"));
    await moveInside(cell("Beta"), "Y");
    expect(calls().slice(4)).toEqual([["r2"], ["r1"]]);
  });

  it("focus that moves inside its row takes the lead back", async () => {
    const { calls } = mount({ expanded: ["r1"] });
    await focus(detailsButton("Beta"));
    await move(outside, cell("gamma"));
    expect(calls()).toEqual([["r1"], ["r3"]]);
    await focus(screen.getByRole("link", { name: "Open Beta" }));
    expect(calls()).toEqual([["r1"], ["r3"], ["r1"]]);
  });

  it("gives way to the pointer's row as the pointer moves, and what changes under it is reported at once and kept when the pointer leaves", async () => {
    const { calls } = mount();
    await focus(detailsButton("Beta"));
    await move(outside, cell("gamma"));
    expect(calls()).toEqual([["r1"], ["r3"]]);
    await focus(detailsButton("alpha"));
    expect(calls()).toEqual([["r1"], ["r3"], ["r2"]]);
    await move(cell("gamma"), outside);
    expect(calls()).toEqual([["r1"], ["r3"], ["r2"]]);
  });

  it("the pointer leads and leaves the rows: the row with focus", async () => {
    const { calls } = mount();
    await focus(detailsButton("Beta"));
    await move(outside, cell("gamma"));
    await move(cell("gamma"), outside);
    expect(calls()).toEqual([["r1"], ["r3"], ["r1"]]);
  });

  // After the end the pointer leads again, so the next row that comes under it is reported
  it.each<[string, (rerender: (props: Props) => Promise<void>) => unknown]>([
    ["focus leaves the body", () => detailsButton("gamma").blur()],
    [
      "focus goes to an element that does not match :focus-visible",
      () =>
        cell("Beta").dispatchEvent(
          new FocusEvent("focusin", { bubbles: true }),
        ),
    ],
  ])(
    "the keyboard walked on from the pointer's row and %s: the pointer's row, once",
    async (_name, end) => {
      const { calls, rerender } = mount();
      await move(outside, cell("Beta"));
      await focus(detailsButton("alpha"));
      await focus(detailsButton("gamma"));
      await end(rerender);
      await tick();
      expect(calls()).toEqual([["r1"], ["r2"], ["r3"], ["r1"]]);
      await slide(cell("Beta"), cell("alpha"));
      expect(calls().slice(4)).toEqual([["r2"]]);
    },
  );

  it("the keyboard's row is no longer drawn: the row its focus moves to, while a pointer rests on another", async () => {
    const { calls, rerender } = mount();
    await move(outside, cell("Beta"));
    await focus(detailsButton("alpha"));
    await focus(detailsButton("gamma"));
    await rerender({ rows: [r1, r2] });
    await tick();
    expect(document.activeElement).toBe(cell("alpha").closest("tr"));
    expect(calls()).toEqual([["r1"], ["r2"], ["r3"], ["r2"]]);
  });

  it.each([
    ["the boundary events only", false],
    ["a pointermove at the same place too", true],
  ])(
    "another row comes under the resting pointer, %s: no call while the keyboard leads, and that row when focus leaves",
    async (_name, withMove) => {
      const { calls } = mount();
      await move(outside, cell("Beta"));
      await focus(detailsButton("alpha"));
      await slide(cell("Beta"), cell("gamma"), withMove);
      expect(calls()).toEqual([["r1"], ["r2"]]);
      detailsButton("alpha").blur();
      await tick();
      expect(calls()).toEqual([["r1"], ["r2"], ["r3"]]);
    },
  );

  it("another row comes under the resting pointer while the pointer leads: that row", async () => {
    const { calls } = mount();
    await focus(detailsButton("alpha"));
    await move(outside, cell("Beta"));
    await slide(cell("Beta"), cell("gamma"));
    expect(calls()).toEqual([["r2"], ["r1"], ["r3"]]);
  });

  it("a scroll brings a row under a pointer that rested outside the rows: no lead, also with WebKit's pointermove", async () => {
    const { calls } = mount();
    await focus(detailsButton("alpha"));
    place.screenY += 200;
    await slide(outside, cell("Beta"), true);
    expect(calls()).toEqual([["r2"]]);
    await moveInside(cell("Beta"), "X");
    expect(calls()).toEqual([["r2"], ["r1"]]);
  });

  it("the row with focus is moved and the table gives focus back while the pointer leads: the pointer keeps the lead", async () => {
    const { calls, rerender } = mount();
    await focus(detailsButton("Beta"));
    await move(outside, cell("gamma"));
    await rerender({ rows: [r3, r2, r1] });
    expect(detailsButton("Beta")).toBe(document.activeElement);
    await slide(cell("gamma"), cell("alpha"));
    expect(calls()).toEqual([["r1"], ["r3"], ["r2"]]);
  });

  it("focus that comes back by keyboard to the control it left takes the lead", async () => {
    const { calls } = mount();
    const outer = document.createElement("button");
    document.body.append(outer);
    await focus(detailsButton("Beta"));
    await focus(outer);
    await move(outside, cell("gamma"));
    await focus(detailsButton("Beta"));
    outer.remove();
    expect(calls()).toEqual([["r1"], [null], ["r3"], ["r1"]]);
  });

  it("a pen that moves takes the lead, also where the browser does not tell how far it went", async () => {
    const { calls } = mount();
    await move(outside, cell("Beta"), "pen");
    await focus(detailsButton("alpha"));
    send("pointermove", cell("Beta"), { pointerType: "pen" });
    await tick();
    expect(calls()).toEqual([["r1"], ["r2"], ["r1"]]);
  });

  it("a touch that moves on the pointer's row or another takes no lead from the keyboard", async () => {
    const { calls } = mount();
    await move(outside, cell("Beta"));
    await focus(detailsButton("alpha"));
    await move(outside, cell("Beta"), "touch");
    await move(cell("Beta"), cell("gamma"), "touch");
    expect(calls()).toEqual([["r1"], ["r2"]]);
  });
});

it("onpointrow does not come back to a row whose focused control was removed", async () => {
  const { calls } = mount();
  // As in Firefox and WebKit, where no event tells of the removal
  const silent = (event: Event) => event.stopImmediatePropagation();
  const button = detailsButton("Beta");
  await focus(button);
  button.addEventListener("focusout", silent);
  button.remove();
  await move(outside, cell("alpha"));
  await move(cell("alpha"), outside);
  expect(calls()).toEqual([["r1"], ["r2"], [null]]);
});

it("onpointrow: a row's details row counts as its row, for the pointer and for focus", async () => {
  const { calls } = mount({ expanded: ["r1"] });
  const details = screen.getByText("More about Beta");
  const link = screen.getByRole("link", { name: "Open Beta" });
  await move(outside, details);
  expect(calls()).toEqual([["r1"]]);
  await move(details, cell("Beta"));
  await move(cell("Beta"), details);
  expect(calls()).toEqual([["r1"]]);
  await move(details, outside);
  expect(calls()).toEqual([["r1"], [null]]);
  await focus(link);
  expect(calls()).toEqual([["r1"], [null], ["r1"]]);
  await focus(detailsButton("Beta"));
  await focus(link);
  expect(calls()).toEqual([["r1"], [null], ["r1"]]);
  link.blur();
  await tick();
  expect(calls()).toEqual([["r1"], [null], ["r1"], [null]]);
});

describe("onpointrow, the rows change and the browser sends no event", () => {
  // The pointer is on r1 and focus in r2, so a table that forgot only one of them would report the other. The rows
  // that come back are the same ones
  it.each<[string, Props, Props]>([
    ["no rows", { rows: [] }, { rows: base.rows }],
    ["status loading", { status: "loading" }, { status: "ready" }],
    ["status failed", { status: "failed" }, { status: "ready" }],
    ["status stopped", { status: "stopped" }, { status: "ready" }],
    ["a fault", { stickyTop: -1 }, { stickyTop: undefined }],
  ])(
    "%s: null once, and no call when the rows come back",
    async (_name, gone, back) => {
      const { calls, rerender } = mount();
      await focus(detailsButton("alpha"));
      await move(outside, cell("Beta"));
      expect(calls()).toEqual([["r2"], ["r1"]]);
      await rerender(gone);
      expect(screen.queryByRole("cell", { name: "Beta" })).toBeNull();
      expect(calls()).toEqual([["r2"], ["r1"], [null]]);
      await rerender(back);
      expect(cell("Beta")).toBeInstanceOf(HTMLElement);
      expect(calls()).toEqual([["r2"], ["r1"], [null]]);
    },
  );

  it("other rows come while a row's button has focus, and go again: the row focus moves to, each time", async () => {
    const { calls, rerender } = mount();
    await focus(detailsButton("alpha"));
    await rerender({ rows: [{ id: "r4", name: "delta" }] });
    await tick();
    await rerender({ rows: base.rows });
    await tick();
    expect(calls()).toEqual([["r2"], ["r4"], ["r1"]]);
  });

  it("the pointer's row goes and the row with focus stays: that row", async () => {
    const { calls, rerender } = mount();
    await focus(detailsButton("alpha"));
    await move(outside, cell("Beta"));
    await rerender({ rows: [r2, r3] });
    expect(calls()).toEqual([["r2"], ["r1"], ["r2"]]);
  });

  it("the same ids in another order, in new objects: no call", async () => {
    const { calls, rerender } = mount();
    await move(outside, cell("Beta"));
    await rerender({ rows: [{ ...r3 }, { ...r2 }, { ...r1 }] });
    expect(calls()).toEqual([["r1"]]);
  });

  it("the table is removed while a row is pointed at: null", async () => {
    const { calls, unmount } = mount();
    await move(outside, cell("Beta"));
    unmount();
    await tick();
    expect(calls()).toEqual([["r1"], [null]]);
  });

  it("the table is removed after the pointer left: no further call", async () => {
    const { calls, unmount } = mount();
    await move(outside, cell("Beta"));
    await move(cell("Beta"), outside);
    unmount();
    await tick();
    expect(calls()).toEqual([["r1"], [null]]);
  });
});

it("onpointrow gets the id as getRowId gives it, and an id that comes as 7 and later as '7' is the same row", async () => {
  const { calls, rerender } = mount({ rows: [{ id: 7, name: "Beta" }, r2] });
  await move(outside, cell("Beta"));
  expect(calls()).toEqual([[7]]);
  await rerender({ rows: [{ id: "7", name: "Beta" }, r2] });
  await move(cell("Beta"), cell("Code Beta"));
  expect(calls()).toEqual([[7]]);
});

it("a new onpointrow is not called for the row already reported, and gets the next change", async () => {
  const { calls, rerender } = mount();
  await move(outside, cell("Beta"));
  const next = vi.fn<(rowId: Pointed) => void>();
  await rerender({ onpointrow: next });
  expect(next).not.toHaveBeenCalled();
  await move(cell("Beta"), cell("alpha"));
  expect(next.mock.calls).toEqual([["r2"]]);
  expect(calls()).toEqual([["r1"]]);
});

describe("pointedRow", () => {
  // The names of the rows marked, by the class the stylesheet draws
  const marked = (): (string | undefined)[] =>
    [...document.querySelectorAll(".sdt-pointed")].map((element) =>
      element.matches("tr.sdt-row")
        ? element.querySelector('[data-sdt-column="name"]')?.textContent?.trim()
        : element.tagName,
    );

  it("marks the data row with that id, its open details row not, beside the row's other classes", async () => {
    const selection: DataTableSelection<Item> = {
      isSelected: ({ row }) => row.id === "r1",
      name: ({ row }) => `Select ${row.name}`,
    };
    const { rerender } = mount({
      pointedRow: "r1",
      expanded: ["r1"],
      rowClass: () => "own",
      selection,
      onselectrow: () => {},
      onselectpage: () => {},
    });
    expect(marked()).toEqual(["Beta"]);
    const row = cell("Beta").closest("tr") as HTMLElement;
    expect([...row.classList].sort()).toEqual([
      "own",
      "sdt-pointed",
      "sdt-row",
      "sdt-selected",
    ]);
    await rerender({ pointedRow: "r2" });
    expect(marked()).toEqual(["alpha"]);
    await rerender({ pointedRow: null });
    expect(marked()).toEqual([]);
  });

  it.each<[string | number, string | number]>([
    [7, "7"],
    ["7", 7],
    [0, 0],
  ])("%j marks the row whose id is %j", (pointedRow, id) => {
    mount({ rows: [r1, { id, name: "seven" }], pointedRow });
    expect(marked()).toEqual(["seven"]);
  });

  it("an id not on the page marks nothing and is no fault, and marks its row once the page holds it", async () => {
    const { rerender } = mount({ rows: [r1, r2], pointedRow: "r3" });
    expect(marked()).toEqual([]);
    expect(screen.queryByRole("alert")).toBeNull();
    await rerender({ rows: base.rows });
    expect(marked()).toEqual(["gamma"]);
  });

  it.each([null, undefined])(
    "%s marks nothing, also not a row whose id is that word",
    (pointedRow) => {
      mount({
        rows: [r1, { id: String(pointedRow), name: "word" }],
        pointedRow,
      });
      expect(screen.getByRole("cell", { name: "word" })).toBeTruthy();
      expect(marked()).toEqual([]);
    },
  );

  it("needs no onpointrow: the pointer on another row raises no error and moves no mark", async () => {
    const { rerender } = mount({ onpointrow: undefined, pointedRow: "r2" });
    await move(outside, cell("Beta"));
    expect(marked()).toEqual(["alpha"]);
    await rerender({ rows: [r2, r3] });
    expect(marked()).toEqual(["alpha"]);
  });

  it("a change calls neither the class hooks nor getRowId, and not onpointrow", async () => {
    const rowClass = vi.fn(() => "");
    const cellClass = vi.fn(() => "");
    const getRowId = vi.fn(({ row }: { row: Item }) => row.id);
    const onpointrow = vi.fn<(rowId: Pointed) => void>();
    const { component } = render(PointedRowHost, {
      rows: base.rows,
      columns: base.columns,
      getRowId,
      rowClass,
      cellClass,
      onpointrow,
    });
    for (const hook of [rowClass, cellClass, getRowId]) hook.mockClear();
    // Cast: the component instance's export
    (component as unknown as { setPointedRow(id: string): void }).setPointedRow(
      "r2",
    );
    await tick();
    expect(marked()).toEqual(["alpha"]);
    expect(rowClass).not.toHaveBeenCalled();
    expect(cellClass).not.toHaveBeenCalled();
    expect(getRowId).not.toHaveBeenCalled();
    expect(onpointrow).not.toHaveBeenCalled();
  });
});
