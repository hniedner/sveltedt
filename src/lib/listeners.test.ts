import { act, fireEvent, render, screen } from "@testing-library/svelte";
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
});
