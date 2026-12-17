import { afterEach, beforeEach, expect, vi, type MockInstance } from "vitest";

// A silent spy on console.error for each test of the calling file; returns what the test wrote, one entry per call:
// its argument, or the list of its arguments when there are more, so a further argument (a thrown error, the rows)
// cannot pass unseen. With `faultsOnly`, a file that causes faults on purpose without asserting each line still fails
// on any other line: a test ends red unless everything written is a `SvelteDT: <code>` fault line of the table (RND-17)
export function useConsoleErrors({
  faultsOnly = false,
}: { faultsOnly?: boolean } = {}): () => unknown[] {
  let spy: MockInstance<Console["error"]>;
  const written = (): unknown[] =>
    spy.mock.calls.map((call): unknown => (call.length === 1 ? call[0] : call));
  beforeEach(() => {
    spy = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    const lines = written();
    spy.mockRestore();
    if (faultsOnly)
      expect(
        lines.filter(
          (line) => !(typeof line === "string" && /^SvelteDT: \w+/.test(line)),
        ),
        "console.error lines that are no fault line of the table",
      ).toEqual([]);
  });
  return written;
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
