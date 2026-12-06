// The gate's own test results for the trace (#508): `pnpm run static` runs this node:test reporter beside the spec and
// no-skip reporters. It writes reports/static/node-test.json under the working folder (the repository root under
// `pnpm run`): each test's file, line, name and status, and the tracked files' fingerprint taken when the run starts,
// so `trace` judges the @spec markers in scripts/ against this run of these files and no other. It prints nothing.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fingerprint, isResult, trackedFiles } from "./gate-step.ts";
import type { TestEvent } from "./no-skip.ts";

/** Where the report is, from the repository root. */
export const NODE_REPORT = "reports/static/node-test.json";

/** A test's end as the trace reads it; an `expectFailure` test passes by failing, so it is no pass of its statement. */
function statusOf({ type, data }: TestEvent): string {
  if (type === "test:fail") return "failed";
  if (data.expectFailure !== undefined) return "expected-failure";
  return data.skip === undefined && data.todo === undefined
    ? "passed"
    : "skipped";
}

export default async function* testResults(source: AsyncIterable<TestEvent>) {
  const report = join(process.cwd(), NODE_REPORT);
  // An earlier run's report is never left to be read: a run killed before the end writes none
  rmSync(report, { force: true });
  const files = trackedFiles(process.cwd());
  const stamp = isResult(files) ? null : fingerprint(process.cwd(), files);
  const tests = [];
  for await (const event of source)
    if (event.type === "test:pass" || event.type === "test:fail")
      tests.push({
        file: event.data.file,
        line: event.data.line,
        name: event.data.name,
        status: statusOf(event),
      });
  mkdirSync(dirname(report), { recursive: true });
  writeFileSync(report, JSON.stringify({ fingerprint: stamp, tests }, null, 2));
  yield* [];
}
