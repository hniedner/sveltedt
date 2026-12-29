import { render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import MovingRows from "../../../test/MovingRows.svelte";

// eslint reads no component's exports
interface Rows {
  rename: (id: string, name: string) => void;
  replace: (ids: readonly string[]) => void;
}
const shown = (): Rows => render(MovingRows).component as unknown as Rows;

// A row that moves is taken out of the document and put back, which drops focus inside it (A11Y-51); the source answers
// new rows in an effect of its own, so the table hears of them in the middle of an update
describe("focus in a row of a local source stays on its control as the row moves", () => {
  const order = () =>
    within(screen.getByRole("table"))
      .getAllByRole("button", { name: /^[a-d]$/ })
      .map((button) => button.textContent)
      .join("");

  it.each([
    ["a", "z", "bcda"],
    ["b", "z", "acdb"],
    ["c", "0", "cabd"],
    ["d", "0", "dabc"],
  ])("%s, renamed to %s", async (id, name, moved) => {
    const component = shown();
    const button = screen.getByRole("button", { name: id });
    button.focus();
    component.rename(id, name);
    await tick();
    expect(order()).toBe(moved);
    expect(document.activeElement).toBe(button);
  });
});

it("the cells of rows a local source's new list brings get their sticky offset", async () => {
  // jsdom has no observer, whose first report sets the offsets; its widths are 0
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly report: () => void;
      constructor(report: () => void) {
        this.report = report;
      }
      observe = () => queueMicrotask(this.report);
      unobserve = () => {};
      disconnect = () => {};
    },
  );
  onTestFinished(() => void vi.unstubAllGlobals());
  const component = shown();
  const offsets = () =>
    [...document.querySelectorAll<HTMLElement>("tbody td")].map((cell) => [
      cell.textContent.trim(),
      cell.style.getPropertyValue("inset-inline-start"),
    ]);
  const all = (ids: string[]) => ids.map((id) => [id, "0px"]);
  await vi.waitFor(() => expect(offsets()).toEqual(all(["a", "b", "c", "d"])));
  component.replace(["e", "f", "g", "h"]);
  await tick();
  expect(offsets()).toEqual(all(["e", "f", "g", "h"]));
});
