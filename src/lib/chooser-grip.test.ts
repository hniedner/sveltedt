import { render } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import DataTable from "./DataTable.svelte";
import type { DataTableColumn, DataTableColumnState } from "./types.ts";

interface Item {
  id: string;
  name: string;
  code: string;
  date: string;
}

// No marker: the chooser grip's statements (COL-49 to COL-53) are real-browser ones (site/browser/chooser-drag.spec.ts);
// these rows pin the chooser's side of a drag in the simulated DOM, where unit tests, the coverage gate and the mutation
// run can see it, and what one mouse in a page in light DOM cannot: a table in a shadow root, a second pointer, a
// cancelled pointer, a line opened before the drag. The simulated DOM has no pointer capture, no elementsFromPoint and
// never shows a popover, so a row stubs them and sends the events a browser would, as column-grip.test.ts and
// column-chooser.test.ts do.
const columns: DataTableColumn<Item>[] = (
  [
    ["name", "Name"],
    ["code", "Code"],
    ["date", "Date"],
  ] as const
).map(([id, label]) => ({ id, label, value: ({ row }) => row[id] }));

// The table inside a shadow root, as a web component holds it, its chooser shown; `sticky` names sticky columns
async function mount(sticky: readonly string[] = []) {
  const host = document.createElement("div");
  document.body.append(host);
  onTestFinished(() => host.remove());
  const root = host.attachShadow({ mode: "open" });
  const oncolumnstate = vi.fn<(next: DataTableColumnState) => void>();
  render(DataTable<Item>, {
    target: root as unknown as HTMLElement,
    props: {
      rows: [{ id: "r1", name: "Alpha", code: "A-1", date: "2026-01-01" }],
      columns: columns.map((c) => ({ ...c, sticky: sticky.includes(c.id) })),
      getRowId: ({ row }: { row: Item }) => row.id,
      caption: "Orders",
      regionLabel: "Orders table",
      columnState: { hidden: [] },
      oncolumnstate,
    },
  });
  const dialog = root.querySelector<HTMLElement>("[popover]")!;
  dialog.dispatchEvent(
    Object.assign(new Event("beforetoggle"), { newState: "open" }),
  );
  await tick();
  const entry = (id: string) =>
    root.querySelector<HTMLElement>(`[data-sdt-entry="${id}"]`)!;
  // The shadow root lists the entry placed at a point, and only it: the document's list would hold the host, not the
  // entry. `listed` places any elements at a point instead
  const places = new Map<string, Element[]>();
  Object.defineProperty(root, "elementsFromPoint", {
    configurable: true,
    value: (x: number, y: number) =>
      places.get(`${String(x)},${String(y)}`) ?? [],
  });
  const listed = (elements: Element[], x = 5, y = 5) =>
    places.set(`${String(x)},${String(y)}`, elements);
  const over = (id: string, x = 5, y = 5) =>
    listed([entry(id), dialog, host], x, y);
  return { root, host, dialog, entry, over, listed, oncolumnstate };
}

// A grip with the capture of a browser
function grip(entry: HTMLElement) {
  const element = entry.querySelector<HTMLElement>("[data-sdt-grip]")!;
  const held = new Set<number>();
  const release = vi.fn((id: number) => held.delete(id));
  Object.assign(element, {
    setPointerCapture: (id: number) => held.add(id),
    releasePointerCapture: release,
    hasPointerCapture: (id: number) => held.has(id),
  });
  return { element, release };
}

const pointer = (type: string, pointerId = 1, clientX = 5, clientY = 5) =>
  new PointerEvent(type, {
    pointerId,
    button: 0,
    clientX,
    clientY,
    bubbles: true,
    cancelable: true,
  });

describe("the chooser's grip in the simulated DOM (COL-50, COL-52)", () => {
  it("in a shadow root, a release over Date's entry moves Name there, read from the shadow root's points", async () => {
    const table = await mount();
    const name = grip(table.entry("name"));
    name.element.dispatchEvent(pointer("pointerdown"));
    table.over("date");
    name.element.dispatchEvent(pointer("pointermove"));
    await tick();
    // While held: Name's entry is the dragged one, Date's is marked at its end, the side Name comes from
    expect(table.entry("name").classList).toContain("sdt-dragged");
    expect(table.entry("date").classList).toContain("sdt-drop-end");
    expect(table.entry("date").classList).not.toContain("sdt-drop-start");
    expect(table.entry("code").className).not.toMatch(/sdt-drop|sdt-dragged/);
    name.element.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], order: ["code", "date", "name"] }],
    ]);
  });

  it("Date's grip held over Name's entry marks Name at its start", async () => {
    const table = await mount();
    const date = grip(table.entry("date"));
    date.element.dispatchEvent(pointer("pointerdown"));
    table.over("name");
    date.element.dispatchEvent(pointer("pointermove"));
    await tick();
    expect(table.entry("name").classList).toContain("sdt-drop-start");
    expect(table.entry("name").classList).not.toContain("sdt-drop-end");
  });

  it("a cancelled pointer ends the drag: no marks, no move, and the next press starts a drag", async () => {
    const table = await mount();
    const name = grip(table.entry("name"));
    name.element.dispatchEvent(pointer("pointerdown"));
    table.over("date");
    name.element.dispatchEvent(pointer("pointermove"));
    name.element.dispatchEvent(pointer("pointercancel"));
    await tick();
    expect(table.entry("date").className).not.toMatch(/sdt-drop/);
    expect(table.oncolumnstate).not.toHaveBeenCalled();
    const code = grip(table.entry("code"));
    code.element.dispatchEvent(pointer("pointerdown", 2));
    code.element.dispatchEvent(pointer("pointerup", 2));
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], order: ["name", "date", "code"] }],
    ]);
  });

  it("a second grip's press while one holds a drag is refused and gives its capture back", async () => {
    const table = await mount();
    const name = grip(table.entry("name"));
    const code = grip(table.entry("code"));
    name.element.dispatchEvent(pointer("pointerdown", 1));
    code.element.dispatchEvent(pointer("pointerdown", 2));
    expect(code.release).toHaveBeenCalledWith(2);
    table.over("date");
    name.element.dispatchEvent(pointer("pointerup", 1));
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], order: ["code", "date", "name"] }],
    ]);
  });

  it("a drag's start closes Date's open line \"More actions\"", async () => {
    const table = await mount();
    const more = table
      .entry("date")
      .querySelector<HTMLButtonElement>('button[aria-expanded="false"]')!;
    more.click();
    await tick();
    expect(
      more.getAttribute("aria-expanded"),
      "could not check: not open",
    ).toBe("true");
    grip(table.entry("name")).element.dispatchEvent(pointer("pointerdown"));
    await tick();
    expect(more.getAttribute("aria-expanded")).toBe("false");
  });

  it("a scroll right after a new press reads the new press's point, not the last drag's", async () => {
    const table = await mount();
    const name = grip(table.entry("name"));
    table.over("date", 50, 50);
    name.element.dispatchEvent(pointer("pointerdown"));
    name.element.dispatchEvent(pointer("pointermove", 1, 50, 50));
    name.element.dispatchEvent(pointer("pointerup", 1, 50, 50));
    // The application keeps its state; Code is pressed where it is, and the chooser scrolls before any move
    table.over("code");
    grip(table.entry("code")).element.dispatchEvent(pointer("pointerdown"));
    table.dialog.dispatchEvent(new Event("scroll"));
    await tick();
    expect(table.entry("date").className).not.toMatch(/sdt-drop/);
  });

  it.each([
    ["no entry", () => undefined],
    [
      "Name's own entry",
      (table: Awaited<ReturnType<typeof mount>>) => table.over("name"),
    ],
  ])("a release over %s moves nothing", async (_, place) => {
    const table = await mount();
    const name = grip(table.entry("name"));
    name.element.dispatchEvent(pointer("pointerdown"));
    place(table);
    name.element.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate).not.toHaveBeenCalled();
  });

  it("a sticky column's entry, which has no grip, is the one marked pinned (COL-49)", async () => {
    const table = await mount(["name"]);
    expect(
      ["name", "code"].map((id) => [
        table.entry(id).classList.contains("sdt-pinned"),
        table.entry(id).querySelector("[data-sdt-grip]") !== null,
      ]),
    ).toEqual([
      [true, false],
      [false, true],
    ]);
  });

  it("a sticky column's entry is no place to land: no mark, and a release there moves nothing", async () => {
    const table = await mount(["name"]);
    const date = grip(table.entry("date"));
    date.element.dispatchEvent(pointer("pointerdown"));
    table.over("name");
    date.element.dispatchEvent(pointer("pointermove"));
    await tick();
    expect(table.entry("name").className).not.toMatch(/sdt-drop/);
    date.element.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate).not.toHaveBeenCalled();
  });

  it("the point's list is read past Code's box, which is no entry, and an entry outside the chooser, to Date's entry", async () => {
    const table = await mount();
    const box = table.entry("code").querySelector('input[type="checkbox"]')!;
    const outside = document.createElement("div");
    outside.dataset.sdtEntry = "code";
    table.host.append(outside);
    const name = grip(table.entry("name"));
    name.element.dispatchEvent(pointer("pointerdown"));
    table.listed([box, outside, table.entry("date"), table.dialog]);
    name.element.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], order: ["code", "date", "name"] }],
    ]);
  });

  it("a move to a point with no entry takes the landing mark away", async () => {
    const table = await mount();
    const name = grip(table.entry("name"));
    name.element.dispatchEvent(pointer("pointerdown"));
    table.over("date");
    name.element.dispatchEvent(pointer("pointermove"));
    await tick();
    expect(table.entry("date").classList).toContain("sdt-drop-end");
    name.element.dispatchEvent(pointer("pointermove", 1, 90, 90));
    await tick();
    expect(table.entry("date").className).not.toMatch(/sdt-drop/);
  });

  it("a scroll of the chooser with no drag marks nothing and throws nothing", async () => {
    const table = await mount();
    const errors: unknown[] = [];
    const record = (event: ErrorEvent) => errors.push(event.error);
    window.addEventListener("error", record);
    onTestFinished(() => window.removeEventListener("error", record));
    table.over("date");
    table.dialog.dispatchEvent(new Event("scroll"));
    await tick();
    expect(errors).toEqual([]);
    expect(table.entry("date").className).not.toMatch(/sdt-drop/);
  });

  it("a scroll before the first move marks the entry at the press's point", async () => {
    const table = await mount();
    table.over("name", 40, 40);
    grip(table.entry("date")).element.dispatchEvent(
      pointer("pointerdown", 1, 40, 40),
    );
    table.dialog.dispatchEvent(new Event("scroll"));
    await tick();
    expect(table.entry("name").classList).toContain("sdt-drop-start");
  });

  it("an entry's grip is marked held only while it holds a drag", async () => {
    const table = await mount();
    const name = grip(table.entry("name"));
    const held = () => name.element.classList.contains("sdt-grip-held");
    expect(name.element.classList).toContain("sdt-grip");
    expect(held()).toBe(false);
    name.element.dispatchEvent(pointer("pointerdown"));
    await tick();
    expect(held()).toBe(true);
    name.element.dispatchEvent(pointer("pointerup"));
    await tick();
    expect(held()).toBe(false);
  });
});
