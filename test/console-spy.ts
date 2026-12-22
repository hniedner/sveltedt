import { cleanup } from "@testing-library/svelte";
import { afterEach, beforeEach, expect, vi, type MockInstance } from "vitest";

// A silent spy on console.error for each test of the calling file; returns what the test wrote, one entry per call:
// its argument, or the list of its arguments when there are more, so a further argument (a thrown error, the rows)
// cannot pass unseen. A line written after the test's last read fails the test, so nothing is written unnoticed (#1761).
// With `faultsOnly`, for a file that causes faults on purpose without asserting each line, an unread
// `SvelteDT: <code>` fault line of the table or the pager (RND-17) passes, and any other unread line still fails
export function useConsoleErrors({
  faultsOnly = false,
}: { faultsOnly?: boolean } = {}): () => unknown[] {
  let spy: MockInstance<Console["error"]>;
  let read = 0;
  const written = (): unknown[] =>
    spy.mock.calls.map((call): unknown => (call.length === 1 ? call[0] : call));
  beforeEach(() => {
    read = 0;
    spy = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    // Unmounted here, before the spy goes, so what an unmount writes is seen too
    cleanup();
    const lines = written();
    spy.mockRestore();
    expect(
      lines
        .slice(read)
        .filter(
          (line) =>
            !(
              faultsOnly &&
              typeof line === "string" &&
              /^SvelteDT: \w+/.test(line)
            ),
        ),
      "console.error lines the test never read",
    ).toEqual([]);
  });
  return () => {
    const lines = written();
    read = lines.length;
    return lines;
  };
}

// Runs `run` with esm-env's DEV false, as a production build has it: a test-side mock of the constant that the export
// conditions decide. The caller imports the component inside `run`, after the mock. It proves our branch on DEV; the
// bundler's own production condition is CON-14's to prove.
export async function inProduction(run: () => Promise<void>): Promise<void> {
  vi.resetModules();
  vi.doMock("esm-env", () => ({ DEV: false, BROWSER: true, NODE: false }));
  try {
    await run();
  } finally {
    vi.doUnmock("esm-env");
    vi.resetModules();
  }
}
