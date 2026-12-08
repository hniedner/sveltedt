import { render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import DetailTable from "../../test/DetailTable.svelte";
import StateTable from "../../test/StateTable.svelte";
import type { DataTableProps } from "./types.ts";

// The focus hand-offs of A11Y-28, A11Y-30 and CHILD-13 must hold however an adopter compiles the component, with
// Svelte's `experimental.async` on or off (#616). Both runs of the gate's test step run this file: vitest.config.ts
// compiles as the repository does, vitest.async.config.ts with async on. The rows repeat the simulated-DOM rows of
// slow-load.test.ts and child-rows.test.ts, which run only in the default compile.
// No marker: the statements are real-browser ones (site/browser/slow-load.spec.ts, select.spec.ts)

interface Item {
  id: string;
  name: string;
}
const r1: Item = { id: "r1", name: "Beta" };
const r2: Item = { id: "r2", name: "alpha" };
const twoRows = [r1, r2];

type Props = Partial<DataTableProps<Item>>;
function state(props: Props): DataTableProps<Item> {
  return {
    rows: twoRows,
    columns: [{ id: "name", label: "Name", value: ({ row }) => row.name }],
    getRowId: ({ row }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    detailName: ({ row }) => "Details for " + row.name,
    status: "ready",
    busy: false,
    expanded: [],
    onexpand: () => {},
    ...props,
  };
}

const focused = (): Element | null => document.activeElement;
const button = (name: string): HTMLElement =>
  screen.getByRole("button", { name });
const link = (name: string): HTMLElement => screen.getByRole("link", { name });
const tableEl = (): HTMLElement => screen.getByRole("table");
// Mounts the table; a test that needs the fake clock starts it before and returns to the real one before it focuses
// or rerenders: under async Svelte's tick() waits on a race of requestAnimationFrame and setTimeout, which a fake
// clock never ends (measured)
function mount(props: Props) {
  const view = render(DetailTable<Item>, state(props));
  return {
    ...view,
    change: (next: Props): Promise<void> => view.rerender(state(next)),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("A11Y-28, a focused Cancel goes", () => {
  const oncancel = (): void => {};

  // Cancel shows after 1 s and 5 s of loading
  async function mountLoading() {
    vi.useFakeTimers();
    const table = mount({ status: "loading", rows: [], oncancel });
    await vi.advanceTimersByTimeAsync(6000);
    vi.useRealTimers();
    const cancel = button("Cancel");
    cancel.focus();
    expect(focused()).toBe(cancel);
    return table;
  }

  it.each<[string, Props]>([
    ["ready with two rows", { rows: twoRows }],
    ["stopped", { status: "stopped", rows: [] }],
    ["failed", { status: "failed", rows: [] }],
    ["loading without oncancel", { status: "loading", rows: [] }],
  ])(
    "moves focus to the table without scrolling when the consumer passes %s",
    async (_row, next) => {
      const table = await mountLoading();
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      try {
        await table.change({
          ...next,
          oncancel: next.status === "loading" ? undefined : oncancel,
        });
        expect(focused()).toBe(tableEl());
        expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
      } finally {
        focus.mockRestore();
      }
    },
  );

  it("leaves focus alone when a Cancel without focus goes", async () => {
    const table = await mountLoading();
    const outside = document.body.appendChild(document.createElement("button"));
    try {
      outside.focus();
      await table.change({ rows: twoRows, oncancel });
      expect(focused()).toBe(outside);
    } finally {
      outside.remove();
    }
  });
});

describe("A11Y-30, a focused Try again goes", () => {
  const onretry = (): void => {};

  it.each<[string, "stopped" | "failed", Props]>([
    ["stopped, then loading", "stopped", { status: "loading" }],
    ["failed, then loading", "failed", { status: "loading" }],
    ["stopped, then ready with two rows", "stopped", { rows: twoRows }],
  ])("moves focus to the table: %s", async (_row, first, next) => {
    const table = mount({ status: first, rows: [], onretry });
    const retry = button("Try again");
    retry.focus();
    expect(focused()).toBe(retry);
    await table.change({ rows: [], ...next, onretry });
    expect(focused()).toBe(tableEl());
  });

  it("leaves focus alone when a Try again without focus goes", async () => {
    const table = mount({ status: "stopped", rows: [], onretry });
    const outside = document.body.appendChild(document.createElement("button"));
    try {
      outside.focus();
      await table.change({ status: "loading", rows: [], onretry });
      expect(focused()).toBe(outside);
    } finally {
      outside.remove();
    }
  });
});

describe("CHILD-13, a closing detail row holds focus and its row stays", () => {
  it.each<[string, (string | number)[], string, (string | number)[], string]>([
    ["r1 closes", ["r1"], "Open Beta", [], "Details for Beta"],
    [
      "r1 stays, r2 closes",
      ["r1", "r2"],
      "Open alpha",
      ["r1"],
      "Details for alpha",
    ],
  ])(
    "%s: focus moves to the row's details button",
    async (_row, before, inside, after, name) => {
      const table = mount({ expanded: before });
      link(inside).focus();
      await table.change({ expanded: after });
      expect(focused()).toBe(button(name));
    },
  );

  it("r1's id changes from 7 to '7' as its detail closes: focus moves to Details for Beta", async () => {
    const asNumber = ({ row }: { row: Item }): string | number =>
      row.id === "r1" ? 7 : row.id;
    const asText = ({ row }: { row: Item }): string | number =>
      row.id === "r1" ? "7" : row.id;
    const table = mount({ expanded: [7], getRowId: asNumber });
    link("Open Beta").focus();
    await table.change({ expanded: [], getRowId: asText });
    expect(focused()).toBe(button("Details for Beta"));
  });

  it("another row's detail closes: focus stays where it is", async () => {
    const table = mount({ expanded: ["r1", "r2"] });
    const inside = link("Open alpha");
    inside.focus();
    await table.change({ expanded: ["r2"] });
    expect(focused()).toBe(inside);
  });

  it("the row goes with its detail: nothing in the table takes focus", async () => {
    const table = mount({ expanded: ["r1"] });
    link("Open Beta").focus();
    const seen: (EventTarget | null)[] = [];
    table.container.addEventListener("focusin", (e) => seen.push(e.target));
    await table.change({ rows: [r2], expanded: [] });
    expect(seen).toEqual([]);
  });

  it("the application sets expanded [] from its own $effect: focus moves to Details for Beta", async () => {
    const view = render(StateTable<Item>, {
      ...state({ expanded: ["r1"] }),
      onstate: () => {},
    });
    link("Open Beta").focus();
    await view.rerender({ closing: true });
    expect(focused()).toBe(button("Details for Beta"));
  });

  it("the application splices its own rows and sets expanded [] at once: focus moves to Details for alpha", async () => {
    let own: { rows: Item[]; expanded: (string | number)[] } | undefined;
    render(StateTable<Item>, {
      ...state({ expanded: ["r2"] }),
      onstate: (s: NonNullable<typeof own>) => (own = s),
    });
    link("Open alpha").focus();
    own?.rows.splice(0, 1);
    if (own) own.expanded = [];
    await tick();
    expect(focused()).toBe(button("Details for alpha"));
  });

  // Inside a shadow root document.activeElement is the host, so the row that holds focus is found by :focus-within
  it("inside a shadow root: focus moves to Details for Beta", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    try {
      const target = host.attachShadow({ mode: "open" });
      const view = render(DetailTable<Item>, {
        target,
        props: state({ expanded: ["r1"] }),
      });
      const shadow = within(target as unknown as HTMLElement);
      shadow.getByRole("link", { name: "Open Beta" }).focus();
      await view.rerender(state({ expanded: [] }));
      expect(target.activeElement).toBe(
        shadow.getByRole("button", { name: "Details for Beta" }),
      );
    } finally {
      host.remove();
    }
  });
});
