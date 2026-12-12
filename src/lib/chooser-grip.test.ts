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
// run can see what one mouse in a page in light DOM cannot: a table in a shadow root, a second pointer, a line opened
// before the drag. The simulated DOM has no pointer capture, no elementsFromPoint and never shows a popover, so a row
// stubs them and sends the events a browser would, as column-grip.test.ts and column-chooser.test.ts do.
const columns: DataTableColumn<Item>[] = (
  [
    ["name", "Name"],
    ["code", "Code"],
    ["date", "Date"],
  ] as const
).map(([id, label]) => ({ id, label, value: ({ row }) => row[id] }));

// The table inside a shadow root, as a web component holds it, its chooser shown
async function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  onTestFinished(() => host.remove());
  const root = host.attachShadow({ mode: "open" });
  const oncolumnstate = vi.fn<(next: DataTableColumnState) => void>();
  render(DataTable<Item>, {
    target: root as unknown as HTMLElement,
    props: {
      rows: [{ id: "r1", name: "Alpha", code: "A-1", date: "2026-01-01" }],
      columns,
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
  // The shadow root lists the entry at a point, and only it: the document's list would hold the host, not the entry
  let at: Element[] = [];
  Object.defineProperty(root, "elementsFromPoint", {
    configurable: true,
    value: () => at,
  });
  const over = (id: string) => {
    at = [entry(id), dialog, host];
  };
  return { entry, over, oncolumnstate };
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

const pointer = (type: string, pointerId = 1) =>
  new PointerEvent(type, {
    pointerId,
    button: 0,
    clientX: 5,
    clientY: 5,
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
    name.element.dispatchEvent(pointer("pointerup"));
    expect(table.oncolumnstate.mock.calls).toEqual([
      [{ hidden: [], order: ["code", "date", "name"] }],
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
});
