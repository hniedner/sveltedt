// @vitest-environment node
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

// The local data source's example, run in a plain Node process: no bundler, no Svelte, no test runner
const script = (url: string) => `
import { createLocalQuery } from ${JSON.stringify(url)};
const rows = Array.from({ length: 25 }, (_, i) => ({ id: 'r' + i }));
const page = createLocalQuery({ rows, columns: { id: {} }, locale: 'en' })({ limit: 2 });
console.log(JSON.stringify({
  ids: page.rows.map((row) => row.id),
  total: page.total,
  unfilteredTotal: page.unfilteredTotal,
}));
`;

let folder: string | undefined;
afterEach(() => {
  if (folder !== undefined) rmSync(folder, { recursive: true, force: true });
  folder = undefined;
});

// @spec("LOCAL-07")
describe("LOCAL-07", () => {
  it("loads and answers alone in an empty folder, in a plain Node process", () => {
    // Alone in the folder, an import of Svelte or of another file of the package does not resolve
    folder = mkdtempSync(join(tmpdir(), "sdt-local-"));
    const copy = join(folder, "query.ts");
    copyFileSync(fileURLToPath(new URL("./query.ts", import.meta.url)), copy);
    const out = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", script(pathToFileURL(copy).href)],
      {
        cwd: folder,
        encoding: "utf8",
        timeout: 30_000,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    expect(JSON.parse(out)).toEqual({
      ids: ["r0", "r1"],
      total: 25,
      unfilteredTotal: 25,
    });
  });
});
