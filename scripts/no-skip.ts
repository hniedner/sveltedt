// No skip (#475): a node:test reporter for the gate's own tests. Node exits 0 on a skipped or todo test, so a skip on a
// "the real repository passes" case would pass its statements unchecked; this reporter makes each one a finding and
// fails the run. `pnpm run static` runs it beside the spec reporter.

/** The fields of a node:test event this reporter reads (node:test's TestEvent, narrowed). */
type TestEvent = {
  type: string;
  data: {
    name: string;
    file?: string;
    line?: number;
    skip?: unknown;
    todo?: unknown;
  };
};

export default async function* noSkip(source: AsyncIterable<TestEvent>) {
  for await (const { type, data } of source) {
    if (
      type !== "test:pass" ||
      (data.skip === undefined && data.todo === undefined)
    )
      continue;
    process.exitCode = 1;
    yield `FINDING no-skip: ${data.file}:${data.line} "${data.name}" is ${data.todo === undefined ? "skipped" : "todo"}: a gate test must run\n`;
  }
}
