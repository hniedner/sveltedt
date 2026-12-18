// SUP-04 of spec/release.md: `pnpm run deps` (scripts/deps.jq) passes the real package.json and finds each planted row.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const ROOT = join(import.meta.dirname, "..");
const SVELTE = join(ROOT, "node_modules/svelte/package.json");
const REAL = JSON.parse(
  readFileSync(join(ROOT, "package.json"), "utf8"),
) as Record<string, unknown>;
const dir = mkdtempSync(join(tmpdir(), "sdt-deps-"));
after(() => rmSync(dir, { recursive: true, force: true }));

/** jq over `pkg` with Svelte's manifest `svelte`: the exit status and what it printed. */
function deps(
  pkg: object,
  svelte = SVELTE,
): { status: number | null; out: string } {
  const file = join(dir, "package.json");
  writeFileSync(file, JSON.stringify(pkg));
  const r = spawnSync(
    "jq",
    [
      "-r",
      "--slurpfile",
      "svelte",
      svelte,
      "-f",
      join(ROOT, "scripts/deps.jq"),
      file,
    ],
    { encoding: "utf8" },
  );
  assert.equal(r.error, undefined, "could not check: jq did not run");
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

// @spec("SUP-04")
test("SUP-04: the real package.json passes, and each planted row is a finding", () => {
  assert.equal(deps(REAL).status, 0);
  const rows: [string, object, RegExp][] = [
    [
      "a ranged development version",
      { devDependencies: { vitest: "^5.0.0" } },
      /vitest is "\^5\.0\.0"/,
    ],
    [
      "no dependencies",
      { dependencies: undefined },
      /dependencies: must be esm-env/,
    ],
    [
      "another esm-env range",
      { dependencies: { "esm-env": "^9.0.0" } },
      /dependencies: must be esm-env/,
    ],
    [
      "a second dependency",
      { dependencies: { "esm-env": "^1.2.1", clsx: "2.0.0" } },
      /clsx/,
    ],
    [
      "a second peer",
      { peerDependencies: { svelte: "^5.0.0", tailwindcss: "^4.0.0" } },
      /tailwindcss/,
    ],
    [
      "no peer",
      { peerDependencies: undefined },
      /peerDependencies: must be svelte/,
    ],
    [
      "an optional dependency",
      { optionalDependencies: { x: "1.0.0" } },
      /optionalDependencies would ship/,
    ],
    [
      "bundled dependencies",
      { bundleDependencies: true },
      /bundleDependencies would ship/,
    ],
  ];
  for (const [row, change, finding] of rows) {
    const r = deps({ ...REAL, ...change });
    assert.equal(r.status, 1, row);
    assert.match(r.out, finding, row);
  }
});

// @spec("SUP-04")
test("SUP-04: a Svelte manifest that declares no esm-env cannot be checked", () => {
  const svelte = join(dir, "svelte.json");
  writeFileSync(svelte, JSON.stringify({ dependencies: {} }));
  const r = deps(REAL, svelte);
  assert.notEqual(r.status, 0);
  assert.match(r.out, /declares no esm-env/);
});
