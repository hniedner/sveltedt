import { act, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, vi } from "vitest";
import {
  footprintProps,
  footprintStates,
  type FootprintRow,
  recordMediaLists,
  slowLoadRun,
  watchListeners,
} from "../../test/footprint.ts";
import DataTable from "./DataTable.svelte";
import type { DataTableProps } from "./types.ts";

const sticky = (on: boolean): Partial<DataTableProps<FootprintRow>> => ({
  stickyHeader: on,
});

// @spec("FOOT-02")
describe("FOOT-02", () => {
  it("holds no listener of its own on document or window while mounted or after unmount", async () => {
    try {
      const own = watchListeners();
      const { rerender, unmount } = render(
        DataTable<FootprintRow>,
        footprintProps(),
      );
      for (const props of footprintStates) {
        await rerender(footprintProps(props));
        expect(own()).toEqual([]);
      }
      unmount();
      expect(own()).toEqual([]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("holds no listener of its own for the search field, in use or after unmount", async () => {
    try {
      const own = watchListeners();
      const { unmount } = render(
        DataTable<FootprintRow>,
        footprintProps({ onsearch: vi.fn(), searchOnEnter: true }),
      );
      const field = screen.getByRole("searchbox");
      await fireEvent.input(field, { target: { value: "beta" } });
      await fireEvent.keyDown(field, { key: "Enter" });
      expect(own()).toEqual([]);
      unmount();
      expect(own()).toEqual([]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("holds no listener of its own through the slow-load run, with a press on Cancel and on each Try again", async () => {
    vi.useFakeTimers();
    try {
      const own = watchListeners();
      const { container, rerender, unmount } = render(
        DataTable<FootprintRow>,
        footprintProps(),
      );
      await slowLoadRun(rerender, container, async (button) => {
        if (button !== null) {
          // A real press focuses the button first, so the focus hand-off runs when the next stop removes it
          button.focus();
          await fireEvent.click(button);
        }
        expect(own()).toEqual([]);
      });
      unmount();
      expect(own()).toEqual([]);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it("holds no listener of its own on document or window while the filter dialog and the column chooser are open, after they close, or after unmount", async () => {
    try {
      const own = watchListeners();
      const { container, unmount } = render(
        DataTable<FootprintRow>,
        footprintProps({
          columns: [
            {
              id: "name",
              label: "Name",
              filter: { kind: "text" },
              value: ({ row }) => row.name,
            },
          ],
          onfilters: vi.fn(),
          oncolumnstate: vi.fn(),
        }),
      );
      // The simulated DOM never opens a popover; the event is what a browser sends before it shows one
      const dialogs = [...container.querySelectorAll("[popover]")];
      // Both the filter dialog and the chooser's dialog are in the document, so "none" cannot pass for want of one
      expect(dialogs).toHaveLength(2);
      const toggle = (newState: "open" | "closed"): Promise<void> => {
        for (const dialog of dialogs)
          dialog.dispatchEvent(
            Object.assign(new Event("beforetoggle"), { newState }),
          );
        return tick();
      };
      // watchListeners counts a document listener of a type Svelte delegates as Svelte's own, so an outside-press
      // listener of type click or pointerdown would hide in it: every listener added to document or window since the
      // mount must be Svelte's own delegated handler
      const added = (): string[] =>
        [document, window].flatMap((target) =>
          // watchListeners has spied on it already: this returns that spy
          vi
            .spyOn(target, "addEventListener")
            .mock.calls.filter(([, listener]) => {
              return (
                (listener as { name?: string }).name !==
                "handle_event_propagation"
              );
            })
            .map(([type]) => type),
        );
      const quiet = (): void => {
        expect(own()).toEqual([]);
        expect(added()).toEqual([]);
      };
      await toggle("open");
      quiet();
      await toggle("closed");
      quiet();
      await toggle("open");
      quiet();
      unmount();
      quiet();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("holds a change listener on a media query list while stickyHeader is on, and none on any list after unmount", async () => {
    try {
      const { lists, report } = recordMediaLists();
      const { rerender, unmount } = render(
        DataTable<FootprintRow>,
        footprintProps(sticky(true)),
      );
      // The positive state first: a list was watched, so "none held" below cannot pass for want of a watcher
      expect(lists.some((list) => list.added.has("change"))).toBe(true);
      // The header's height changes: the observer reports again, and the table releases the first list before it
      // watches the second (the release is the line under test: the first list ends with no listener)
      await act(report);
      expect(lists).toHaveLength(2);
      expect(lists.map((list) => list.held())).toEqual([[], ["change"]]);
      await rerender(footprintProps(sticky(false)));
      await rerender(footprintProps(sticky(true)));
      unmount();
      expect(lists.map((list) => list.held())).toEqual(lists.map(() => []));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("observes the sticky columns' cells while they are sticky, clears a column's offset on every cell when it is not, and no observer observes after unmount", async () => {
    try {
      const { observing } = recordMediaLists();
      const columns = (
        nameSticky: boolean,
        codeSticky = true,
      ): DataTableProps<FootprintRow> =>
        footprintProps({
          rows: [
            { id: "r1", name: "Beta" },
            { id: "r2", name: "Gamma" },
          ],
          columns: [
            {
              id: "name",
              label: "Name",
              value: ({ row }) => row.name,
              footer: "Total",
              sticky: nameSticky,
            },
            {
              id: "code",
              label: "Code",
              value: ({ row }) => row.id,
              sticky: codeSticky,
            },
          ],
        });
      const { container, rerender, unmount } = render(
        DataTable<FootprintRow>,
        columns(true),
      );
      // The offsets on a column's header, body and footer cells, found by the header cell's place in its row
      const offsets = (id: string): string[] => {
        const head = container.querySelector(
          `th[data-sdt-column="${id}"]`,
        ) as HTMLTableCellElement;
        const place = [...head.parentElement!.children].indexOf(head);
        return [
          ...container.querySelectorAll("thead tr, tbody tr, tfoot tr"),
        ].map((row) =>
          (row.children[place] as HTMLElement).style.getPropertyValue(
            "inset-inline-start",
          ),
        );
      };
      // The positive state first: an observer reported, so the cells got their offsets (jsdom's widths are 0), and
      // "none observes" below cannot pass for want of an observer
      expect(offsets("name")).toEqual(["0px", "0px", "0px", "0px"]);
      expect(offsets("code")).toEqual(["0px", "0px", "0px", "0px"]);
      expect(observing()).toBeGreaterThan(0);
      await rerender(columns(false));
      expect(offsets("name")).toEqual(["", "", "", ""]);
      expect(offsets("code")).toEqual(["0px", "0px", "0px", "0px"]);
      expect(observing()).toBeGreaterThan(0);
      await rerender(columns(true));
      expect(offsets("name")).toEqual(["0px", "0px", "0px", "0px"]);
      // The last sticky column goes: its cells' offsets are cleared too
      await rerender(columns(false, false));
      expect(offsets("name")).toEqual(["", "", "", ""]);
      expect(offsets("code")).toEqual(["", "", "", ""]);
      unmount();
      expect(observing()).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
