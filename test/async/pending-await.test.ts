import { render, screen } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import type { DataTableProps } from "../../src/lib/types.ts";
import AwaitParent from "./AwaitParent.svelte";

// No marker: #616, a real-browser statement's rows in the simulated DOM. A parent whose template awaits a value of the
// same state as the props it passes holds Svelte's batch until the await settles; the hand-offs of A11Y-30 and
// CHILD-13 must hold once it settles, and until then the old elements stay and keep focus. The parent compiles only
// with `experimental.async`, so this file also fails when this run is not the async compile it claims to be

interface Item {
  readonly id: string;
  readonly name: string;
}
const given: DataTableProps<Item> = {
  rows: [
    { id: "r1", name: "Beta" },
    { id: "r2", name: "alpha" },
  ],
  columns: [{ id: "name", label: "Name", value: ({ row }) => row.name }],
  getRowId: ({ row }) => row.id,
  caption: "Orders",
  regionLabel: "Orders table",
  detailName: ({ row }) => "Details for " + row.name,
  status: "ready",
  busy: false,
  expanded: [],
  onexpand: () => {},
};

// `wait` answers at once until the test holds it; every call from then on settles when `release` is called. `release`
// first waits until the table's change has called `wait(true)`, so it cannot run before the await it releases exists
function held() {
  const pending: (() => void)[] = [];
  let asked = 0;
  let hold = false;
  return {
    wait: (next: boolean): Promise<string> => {
      if (!hold) return Promise.resolve("settled " + next);
      if (next) asked++;
      return new Promise((resolve) =>
        pending.push(() => resolve("settled " + next)),
      );
    },
    hold: (): void => {
      hold = true;
    },
    release: async (): Promise<void> => {
      await expect.poll(() => asked).toBeGreaterThan(0);
      for (const settle of pending.splice(0)) settle();
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

const awaited = (): string | null => screen.getByTestId("awaited").textContent;

it.each<
  [
    string,
    Partial<DataTableProps<Item>>,
    Partial<DataTableProps<Item>>,
    () => HTMLElement,
    () => HTMLElement,
  ]
>([
  [
    "CHILD-13: expanded becomes []",
    { expanded: ["r1"] },
    { expanded: [] },
    () => screen.getByRole("link", { name: "Open Beta" }),
    () => screen.getByRole("button", { name: "Details for Beta" }),
  ],
  [
    "A11Y-30: stopped becomes loading",
    { rows: [], status: "stopped", onretry: () => {} },
    { status: "loading" },
    () => screen.getByRole("button", { name: "Try again" }),
    () => screen.getByRole("table"),
  ],
])(
  "%s: while the await is pending the focused element stays and keeps focus; once it settles focus is on the handed-to element",
  async (_row, props, after, inside, handedTo) => {
    const gate = held();
    const view = render(AwaitParent, {
      ...given,
      ...props,
      after,
      next: false,
      wait: gate.wait,
    });
    await expect.poll(awaited).toBe("settled false");
    const before = inside();
    before.focus();
    gate.hold();
    await view.rerender({ next: true });
    // The batch is held: the awaited text is the old one, and the focused element is still in the document with focus
    expect(awaited()).toBe("settled false");
    expect(before.isConnected).toBe(true);
    expect(document.activeElement).toBe(before);
    await gate.release();
    await expect.poll(awaited).toBe("settled true");
    await expect.poll(() => document.activeElement).toBe(handedTo());
  },
);

// A11Y-28 needs Cancel, which shows after 6 s of loading: the fake clock runs to it, then the real one returns, since
// under async Svelte's tick() races requestAnimationFrame against setTimeout and never ends under a fake clock
it("A11Y-28: while the await is pending the focused Cancel stays and keeps focus; once it settles focus is on the table", async () => {
  const gate = held();
  vi.useFakeTimers();
  const view = render(AwaitParent, {
    ...given,
    rows: [],
    status: "loading",
    oncancel: () => {},
    after: { status: "ready", rows: given.rows },
    next: false,
    wait: gate.wait,
  });
  await vi.advanceTimersByTimeAsync(6000);
  vi.useRealTimers();
  expect(awaited()).toBe("settled false");
  const cancel = screen.getByRole("button", { name: "Cancel" });
  cancel.focus();
  gate.hold();
  await view.rerender({ next: true });
  // The batch is held: Cancel is still in the document with focus, and the table still shows no rows
  expect(awaited()).toBe("settled false");
  expect(cancel.isConnected).toBe(true);
  expect(document.activeElement).toBe(cancel);
  expect(screen.queryByRole("row", { name: /Beta/ })).toBeNull();
  await gate.release();
  await expect.poll(awaited).toBe("settled true");
  await expect
    .poll(() => document.activeElement)
    .toBe(screen.getByRole("table"));
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
});
