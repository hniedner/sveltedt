// @vitest-environment node
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const QUERY_URL = new URL("./query.ts", import.meta.url).href;

// The script runs spec/local.md's example in a plain Node process: no bundler, no Svelte, no test runner
const SCRIPT = `
import { createQuery } from ${JSON.stringify(QUERY_URL)};
const rows = Array.from({ length: 25 }, (_, i) => ({ id: 'r' + i }));
const page = createQuery({ rows, columns: { id: {} }, locale: 'en' })({ limit: 2 });
console.log(JSON.stringify({
  ids: page.rows.map((row) => row.id),
  total: page.total,
  unfilteredTotal: page.unfilteredTotal,
}));
`;

// @spec("LOCAL-06")
describe("LOCAL-06", () => {
  it("loads and answers in a plain Node process", () => {
    const out = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", SCRIPT],
      { encoding: "utf8", timeout: 30_000, stdio: ["ignore", "pipe", "pipe"] },
    );
    expect(JSON.parse(out)).toEqual({
      ids: ["r0", "r1"],
      total: 25,
      unfilteredTotal: 25,
    });
  });
});
