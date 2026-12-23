// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
} from "node:fs";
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
  it("loads and answers from its source without Svelte, in a plain Node process", () => {
    // Only the files that hold no Svelte are there, so an import of Svelte or of another file does not resolve
    folder = mkdtempSync(join(tmpdir(), "sdt-local-"));
    const lib = fileURLToPath(new URL("..", import.meta.url));
    mkdirSync(join(folder, "local"));
    for (const file of ["checks.ts", "client-text.ts"])
      copyFileSync(join(lib, file), join(folder, file));
    for (const file of readdirSync(join(lib, "local")))
      if (!/\.(test|svelte)\.ts$/.test(file) && file !== "index.ts")
        copyFileSync(join(lib, "local", file), join(folder, "local", file));
    const copy = join(folder, "local", "query.ts");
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
