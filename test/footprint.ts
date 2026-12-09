import { render, within } from "@testing-library/svelte";
import type { Component } from "svelte";
import { expect, vi } from "vitest";
import type { DataTableProps } from "../src/lib/types.ts";
import ListenerControl from "./ListenerControl.svelte";

// The footprint tests' table (FOOT-01, FOOT-02). Each of them lives in a test file of its own: every test file
// gets a fresh document, so its first mount is the first in that document, and nothing an earlier mount left
// behind can hide in what the test measures before it.

export interface FootprintRow {
  id: string;
  name: string;
}

// The props of a mount or rerender, in full, so no prop of an earlier state stays behind
export function footprintProps(
  props: Partial<DataTableProps<FootprintRow>> = {},
): DataTableProps<FootprintRow> {
  return {
    rows: [{ id: "r1", name: "Beta" }],
    columns: [{ id: "name", label: "Name", value: ({ row }) => row.name }],
    getRowId: ({ row }) => row.id,
    caption: "Orders",
    regionLabel: "Orders table",
    status: "ready",
    busy: false,
    ...props,
  };
}

// The rerenders after a mount with status ready and one row: loading, failed, ready with rows, busy, the alert
export const footprintStates: Partial<DataTableProps<FootprintRow>>[] = [
  { status: "loading" },
  { status: "failed" },
  {
    rows: [
      { id: "r1", name: "Beta" },
      { id: "r2", name: "Gamma" },
    ],
  },
  { busy: true },
  { columns: [] },
];

// The slow-load run of FOOT-01 and FOOT-02, under fake timers, after a mount with status ready: loading with
// `oncancel` to the progress indicator at 1000 ms and to the still-loading text with "Cancel" at 6000 ms, then
// stopped and failed, each with "Try again", then ready with rows, which removes "Try again". `stop` runs at each of
// the five stops, given that stop's button if any.
export async function slowLoadRun(
  rerender: (props: DataTableProps<FootprintRow>) => Promise<void>,
  container: HTMLElement,
  stop: (button: HTMLElement | null) => void | Promise<void>,
): Promise<void> {
  const callbacks = { oncancel: () => {}, onretry: () => {} };
  await rerender(footprintProps({ status: "loading", ...callbacks }));
  await vi.advanceTimersByTimeAsync(1000);
  expect(container.querySelector("[data-sdt-progress]")).not.toBeNull();
  await stop(null);
  await vi.advanceTimersByTimeAsync(5000);
  expect(container.textContent).toContain("Still loading");
  await stop(within(container).getByRole("button", { name: "Cancel" }));
  for (const status of ["stopped", "failed"] as const) {
    await rerender(footprintProps({ status, ...callbacks }));
    await stop(within(container).getByRole("button", { name: "Try again" }));
  }
  await rerender(footprintProps(callbacks));
  expect(
    within(container).queryByRole("button", { name: "Try again" }),
  ).toBeNull();
  await stop(null);
}

// Wraps addEventListener and removeEventListener on document and window, then mounts and unmounts the control to
// measure what Svelte itself delegates to the document; the control handles every event type the measured component
// handles. Returns a reader of the listeners held beyond those, per target and event type. The caller restores the
// wrapped methods (vi.restoreAllMocks). Stated limit: a document listener of a type the control handles counts as
// Svelte's own, so one the component added would not show.
export function watchListeners(
  control: Component = ListenerControl,
): () => string[] {
  // Listeners added minus removed, per target and event type
  const held = new Map<string, number>();
  const count = (key: string, step: number): void => {
    held.set(key, (held.get(key) ?? 0) + step);
  };
  for (const [name, target] of [
    ["document", document],
    ["window", window],
  ] as const) {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    vi.spyOn(target, "addEventListener").mockImplementation(
      (type, listener, options) => {
        count(`${name} ${type}`, 1);
        add(type, listener, options);
      },
    );
    vi.spyOn(target, "removeEventListener").mockImplementation(
      (type, listener, options) => {
        count(`${name} ${type}`, -1);
        remove(type, listener, options);
      },
    );
  }
  render(control).unmount();
  const svelte = new Set(held.keys());
  return () =>
    [...held]
      .filter(([key, n]) => n !== 0 && !svelte.has(key))
      .map(([key]) => key);
}

// A media query list the table watched: the event types a listener was added for, and those still held (added minus
// removed)
export interface RecordedMediaList {
  readonly query: string;
  readonly added: Set<string>;
  held(): string[];
}

// Replaces `matchMedia` (jsdom has none) by one that records every list it returns and every listener added to or
// removed from it, `addListener` and `removeListener` included, as `change` listeners. The caller restores it
// (vi.unstubAllGlobals). Returns the lists in the order they were made. Stated limit: a list the table obtains by
// another call than `matchMedia` is not seen. The sticky header watches the viewport only where it can also observe
// the header row's height, so `ResizeObserver` (jsdom has none either) is replaced too, by one that reports once when
// an element is observed, as a browser does, and again on `report()` (a change of the row's height) for every observer
// not yet disconnected; `observing()` counts those.
export function recordMediaLists(): {
  lists: RecordedMediaList[];
  report: () => void;
  observing: () => number;
} {
  const lists: RecordedMediaList[] = [];
  const live = new Set<() => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly #report: () => void;
      constructor(report: () => void) {
        this.#report = report;
      }
      observe(): void {
        live.add(this.#report);
        this.#report();
      }
      disconnect(): void {
        live.delete(this.#report);
      }
    },
  );
  vi.stubGlobal("matchMedia", (query: string) => {
    const counts = new Map<string, number>();
    const added = new Set<string>();
    const count = (type: string, step: number): void => {
      counts.set(type, (counts.get(type) ?? 0) + step);
      if (step > 0) added.add(type);
    };
    lists.push({
      query,
      added,
      held: () => [...counts].filter(([, n]) => n !== 0).map(([type]) => type),
    });
    return {
      matches: false,
      media: query,
      onchange: null,
      addEventListener: (type: string) => count(type, 1),
      removeEventListener: (type: string) => count(type, -1),
      addListener: () => count("change", 1),
      removeListener: () => count("change", -1),
      dispatchEvent: () => false,
    };
  });
  return {
    lists,
    report: () => {
      for (const report of [...live]) report();
    },
    // The observers not yet disconnected
    observing: () => live.size,
  };
}
