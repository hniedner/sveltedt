// Builds what size-limit measures (.size-limit.json, PRD-P3 and PRD-P5) under reports/size/: the package built by
// svelte-package, each probe entry imported from it by its name as a consumer's production build does (the
// repository's Vite and the Svelte plugin; every emitted chunk, the Svelte runtime included), and the stylesheet
// minified by Lightning CSS. Each probe is built a second time without Svelte's runtime, which an application ships once
// whatever it imports: the figures of the README's Size table, which must stand within 0.3 kB of them (#1807).
//   node scripts/size-probes.ts && size-limit
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { transform } from "lightningcss";
import { build } from "vite";
import { sizeTable } from "./size-table.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "reports", "size");
const PACKAGE = "@coding_doc/sveltedt";
const PROBE = `export { DataTable, Pagination } from "${PACKAGE}";\n`;
const PROBES: Record<string, string> = {
  probe: PROBE,
  connection: `${PROBE}export * from "${PACKAGE}/connection";\n`,
  local: `${PROBE}export * from "${PACKAGE}/local";\n`,
  query: `${PROBE}export * from "${PACKAGE}/query";\n`,
};
// `./query` needs no table beside it: a server imports it alone
const QUERY_ALONE = `export * from "${PACKAGE}/query";\n`;

const gzipped = (code: string | Uint8Array): number =>
  gzipSync(code, { level: 9 }).length;
const src = join(out, "src");
// Builds an entry into the folder `name` and returns its chunks' size; `own` leaves Svelte's runtime out
async function probe(name: string, entry: string, own: boolean) {
  const input = join(src, `${name}.js`);
  writeFileSync(input, entry);
  const built = await build({
    configFile: false,
    root: src,
    logLevel: "warn",
    mode: "production",
    plugins: [svelte()],
    build: {
      outDir: join(out, name),
      emptyOutDir: true,
      rolldownOptions: {
        input,
        // The entry keeps its exports, or the build would shake the table away
        preserveEntrySignatures: "strict",
        external: own ? [/^svelte(\/|$)/] : [],
      },
    },
  });
  if (Array.isArray(built) || !("output" in built))
    throw new Error(`could not check: the probe ${name} gave no single build`);
  return built.output
    .filter((file) => file.type === "chunk")
    .reduce((sum, chunk) => sum + gzipped(chunk.code), 0);
}

rmSync(out, { recursive: true, force: true });
execFileSync(
  join(root, "node_modules", ".bin", "svelte-package"),
  ["-i", "src/lib", "-o", "dist"],
  { cwd: root, stdio: "inherit" },
);
// The package reached by its name through its exports, as an install links it
mkdirSync(join(src, "node_modules", "@coding_doc"), { recursive: true });
symlinkSync(root, join(src, "node_modules", PACKAGE), "dir");
const whole: Record<string, number> = {};
const own: Record<string, number> = {};
for (const [name, entry] of Object.entries(PROBES)) {
  whole[name] = await probe(name, entry, false);
  own[name] = await probe(`${name}-own`, entry, true);
}
const css = transform({
  filename: "styles.css",
  code: readFileSync(join(root, "dist", "styles.css")),
  minify: true,
}).code;
writeFileSync(join(out, "styles.min.css"), css);

const table = own.probe ?? Number.NaN;
const findings = sizeTable(readFileSync(join(root, "README.md"), "utf8"), {
  "`DataTable` and `Pagination`": table,
  "`@coding_doc/sveltedt/connection`, beside them":
    (own.connection ?? Number.NaN) - table,
  "`@coding_doc/sveltedt/local`, beside them":
    (own.local ?? Number.NaN) - table,
  "`@coding_doc/sveltedt/query`, alone": await probe(
    "query-alone",
    QUERY_ALONE,
    true,
  ),
  "`@coding_doc/sveltedt/styles.css`, minified": gzipped(css),
  "Svelte's runtime, as far as the table and the pager use it":
    (whole.probe ?? Number.NaN) - table,
});
if (findings.length > 0) {
  console.error(["README.md, Size:", ...findings].join("\n  "));
  process.exitCode = 1;
}
