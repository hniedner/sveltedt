import { onTestFinished } from "vitest";

/** Stands in for a function of the window the test's document is in, until the test ends. */
export function stubView(name: string, value: unknown): void {
  const view = document.defaultView as unknown as Record<string, unknown>;
  const before = view[name];
  view[name] = value;
  onTestFinished(() => {
    view[name] = before;
  });
}
