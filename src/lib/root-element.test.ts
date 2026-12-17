import { render } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import {
  footprintProps,
  footprintStates,
  type FootprintRow,
  slowLoadRun,
} from "../../test/footprint.ts";
import DataTable from "./DataTable.svelte";
import { useConsoleErrors } from "../../test/console-spy.ts";

// The faults these tests cause on purpose: the table writes its fault line (RND-17), kept out of the run's output
useConsoleErrors({ faultsOnly: true });

// @spec("FOOT-01")
describe("FOOT-01", () => {
  const root = document.documentElement;
  const snapshot = (): string[] => [
    ...[...root.attributes].map(({ name, value }) => `${name}=${value}`),
    root.style.cssText,
  ];

  it("leaves the root element's attributes and inline style unchanged through mount, every state and unmount", async () => {
    const before = snapshot();
    const { rerender, unmount } = render(
      DataTable<FootprintRow>,
      footprintProps(),
    );
    expect(snapshot()).toEqual(before);
    for (const props of footprintStates) {
      await rerender(footprintProps(props));
      expect(snapshot()).toEqual(before);
    }
    unmount();
    expect(snapshot()).toEqual(before);
  });

  it("leaves them unchanged through the slow-load run: the indicator, Cancel, stopped and failed with Try again", async () => {
    vi.useFakeTimers();
    try {
      const before = snapshot();
      const { container, rerender, unmount } = render(
        DataTable<FootprintRow>,
        footprintProps(),
      );
      await slowLoadRun(rerender, container, () => {
        expect(snapshot()).toEqual(before);
      });
      unmount();
      expect(snapshot()).toEqual(before);
    } finally {
      vi.useRealTimers();
    }
  });
});
