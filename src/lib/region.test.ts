import { render, screen } from "@testing-library/svelte";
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
import DataTable from "./DataTable.svelte";
import type { DataTableProps } from "./types.ts";
import { useConsoleErrors } from "../../test/console-spy.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

interface Item {
  id: string;
}

// The one observer the table builds: what it was handed, what it watches, whether it was disconnected. jsdom has no
// ResizeObserver, so this stub lives only here (a test of an adopter's own has none either, which the last row pins)
class Recorder {
  static all: Recorder[] = [];
  watched: Element[] = [];
  disconnected = false;
  readonly callback: () => void;
  constructor(callback: () => void) {
    this.callback = callback;
    Recorder.all.push(this);
  }
  observe(element: Element): void {
    this.watched.push(element);
  }
  disconnect(): void {
    this.disconnected = true;
  }
}

beforeEach(() => {
  Recorder.all = [];
  vi.stubGlobal("ResizeObserver", Recorder);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function props(more: Partial<DataTableProps<Item>> = {}): DataTableProps<Item> {
  return {
    rows: [{ id: "r1" }],
    columns: [{ id: "id", label: "Id", value: ({ row }) => row.id }],
    getRowId: ({ row }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    ...more,
  };
}

// jsdom lays nothing out: the sizes a browser would measure, along one axis, on a region that scrolls both ways as the
// package stylesheet makes it (overflow-x auto, overflow-y computing to auto beside it); jsdom loads no stylesheet
function measure(
  region: HTMLElement,
  content: number,
  shown: number,
  axis: "Width" | "Height" = "Width",
): void {
  region.style.overflow = "auto";
  Object.defineProperty(region, `scroll${axis}`, {
    configurable: true,
    value: content,
  });
  Object.defineProperty(region, `client${axis}`, {
    configurable: true,
    value: shown,
  });
}

async function mount() {
  const view = render(DataTable<Item>, props());
  await tick();
  const region = screen.getByRole("region", { name: "Orders table" });
  const [observer] = Recorder.all;
  if (!observer) throw new Error("no observer was built");
  return { view, region, observer };
}

// No marker: A11Y-12 is a real-browser statement (site/browser/table.spec.ts); these rows pin the effect's logic in
// the simulated DOM, where the unit gate and mutation testing can see it
describe("A11Y-12, the region's Tab stop in the simulated DOM", () => {
  it("sets tabindex 0 when the content is wider than the region, and removes it when it is not", async () => {
    const { region, observer } = await mount();
    measure(region, 700, 600);
    observer.callback();
    expect(region.getAttribute("tabindex")).toBe("0");
    measure(region, 600, 600);
    observer.callback();
    expect(region.hasAttribute("tabindex")).toBe(false);
  });

  // A region whose height the application caps scrolls its rows (PRD-A2: "a scroll container whose content overflows")
  it("sets tabindex 0 when the content is taller than the region", async () => {
    const { region, observer } = await mount();
    measure(region, 700, 600, "Height");
    observer.callback();
    expect(region.getAttribute("tabindex")).toBe("0");
  });

  // Only a region the user can scroll is a stop: overflow auto or scroll; hidden scrolls by script only, visible (no
  // package stylesheet) not at all
  it.each([
    ["scroll", "0"],
    ["hidden", null],
    ["visible", null],
  ])(
    "with overflow %s on both axes and wider, taller content: tabindex %s",
    async (overflow, tabindex) => {
      const { region, observer } = await mount();
      measure(region, 700, 600);
      measure(region, 700, 600, "Height");
      region.style.overflow = overflow;
      const style = getComputedStyle(region);
      expect(
        [style.overflowX, style.overflowY],
        "could not check: jsdom does not compute the overflow set",
      ).toEqual([overflow, overflow]);
      observer.callback();
      expect(region.getAttribute("tabindex")).toBe(tabindex);
    },
  );

  // Each axis is read with its own overflow: with overflow-x hidden, wider content makes no stop, taller content does
  it("with overflow-x hidden: no tabindex for wider content, tabindex 0 once it is taller too", async () => {
    const { region, observer } = await mount();
    measure(region, 700, 600);
    region.style.overflowX = "hidden";
    observer.callback();
    expect(region.hasAttribute("tabindex")).toBe(false);
    measure(region, 700, 600, "Height");
    region.style.overflowX = "hidden";
    observer.callback();
    expect(region.getAttribute("tabindex")).toBe("0");
  });

  // The only guard for the `[box, ...box.children]` loop: not an implementation pin, do not delete it
  it("watches the region and the table, and nothing else", async () => {
    const { region, observer } = await mount();
    expect(observer.watched).toEqual([region, region.querySelector("table")]);
  });

  it("disconnects its observer when the table unmounts", async () => {
    const { view, observer } = await mount();
    expect(observer.disconnected).toBe(false);
    view.unmount();
    expect(observer.disconnected).toBe(true);
  });

  it("builds no observer for invalid input, which has no region", async () => {
    render(DataTable<Item>, props({ columns: [] }));
    await tick();
    expect(Recorder.all).toEqual([]);
  });

  it("builds a second observer, and disconnects the first, when the region comes back after invalid input", async () => {
    const view = render(DataTable<Item>, props());
    await tick();
    const [first] = Recorder.all;
    await view.rerender(props({ columns: [] }));
    await tick();
    expect(first?.disconnected).toBe(true);
    await view.rerender(props());
    await tick();
    const region = screen.getByRole("region", { name: "Orders table" });
    expect(Recorder.all).toHaveLength(2);
    expect(Recorder.all[1]?.watched).toEqual([
      region,
      region.querySelector("table"),
    ]);
  });

  // A region that took focus by script (FILT-50) keeps a stop for it: -1 while it is no Tab stop, gone with its focus
  it("gives a focused region tabindex -1 when the content fits, and removes it on blur", async () => {
    const { region, observer } = await mount();
    measure(region, 700, 600);
    observer.callback();
    region.focus();
    measure(region, 600, 600);
    observer.callback();
    expect(document.activeElement).toBe(region);
    expect(region.getAttribute("tabindex")).toBe("-1");
    region.blur();
    expect(region.hasAttribute("tabindex")).toBe(false);
  });

  // The stop held for the focus (-1) becomes a Tab stop (0) while focused: the blur that ends the hold keeps it
  it("keeps the Tab stop of a wide region on blur", async () => {
    const { region, observer } = await mount();
    measure(region, 700, 600);
    observer.callback();
    region.focus();
    measure(region, 600, 600);
    observer.callback();
    expect(
      region.getAttribute("tabindex"),
      "could not check: no stop held for the focus",
    ).toBe("-1");
    measure(region, 700, 600);
    observer.callback();
    region.blur();
    expect(region.getAttribute("tabindex")).toBe("0");
  });

  // A hidden column's badge (FILT-50) on a wide region: focus there, and its Tab stop stays through the blur
  it("a hidden column's badge focuses a wide region and keeps its tabindex 0", async () => {
    render(
      DataTable<Item>,
      props({
        columns: [
          {
            id: "id",
            label: "Id",
            value: ({ row }) => row.id,
            filter: { kind: "text" },
          },
          { id: "note", label: "Note", value: () => "" },
        ],
        filters: { id: { kind: "text", text: "r" } },
        onfilters: () => {},
        columnState: { hidden: ["id"] },
      }),
    );
    await tick();
    const region = screen.getByRole("region", { name: "Orders table" });
    measure(region, 700, 600);
    Recorder.all[0]?.callback();
    screen
      .getByRole("button", {
        name: "Clear filter Id (hidden column): contains “r”",
      })
      .click();
    expect(document.activeElement).toBe(region);
    expect(region.getAttribute("tabindex")).toBe("0");
    region.blur();
    expect(region.getAttribute("tabindex")).toBe("0");
  });

  // Inside a shadow root document.activeElement is the host, so the focused region is found by :focus
  it("keeps tabindex -1 on a focused region inside a shadow root when the content fits", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => host.remove());
    const target = host.attachShadow({ mode: "open" });
    render(DataTable<Item>, { target, props: props() });
    await tick();
    const region = target.querySelector<HTMLElement>('[role="region"]');
    const [observer] = Recorder.all;
    if (!region || !observer) throw new Error("no region or observer");
    region.tabIndex = -1;
    region.focus();
    expect(document.activeElement).toBe(host);
    measure(region, 600, 600);
    observer.callback();
    expect(region.getAttribute("tabindex")).toBe("-1");
  });

  it("neither throws nor sets a tabindex where the environment has no ResizeObserver", async () => {
    vi.unstubAllGlobals();
    expect(typeof ResizeObserver).toBe("undefined");
    render(DataTable<Item>, props());
    await tick();
    expect(
      screen
        .getByRole("region", { name: "Orders table" })
        .hasAttribute("tabindex"),
    ).toBe(false);
  });
});
