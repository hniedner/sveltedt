// Builds what size-limit measures (.size-limit.json, PRD-P3 and PRD-P5) under reports/size/: the package built by
// svelte-package, each probe entry imported from it by its name as a consumer's production build does (the
// repository's Vite and the Svelte plugin; every emitted chunk, the Svelte runtime included), and the stylesheet
// minified by Lightning CSS.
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
import { transform } from "lightningcss";
import { build } from "vite";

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

rmSync(out, { recursive: true, force: true });
execFileSync(
  join(root, "node_modules", ".bin", "svelte-package"),
  ["-i", "src/lib", "-o", "dist"],
  { cwd: root, stdio: "inherit" },
);
// The package reached by its name through its exports, as an install links it
const src = join(out, "src");
mkdirSync(join(src, "node_modules", "@coding_doc"), { recursive: true });
symlinkSync(root, join(src, "node_modules", PACKAGE), "dir");
for (const [name, entry] of Object.entries(PROBES)) {
  writeFileSync(join(src, `${name}.js`), entry);
  await build({
    configFile: false,
    root: src,
    logLevel: "warn",
    mode: "production",
    plugins: [svelte()],
    build: {
      outDir: join(out, name),
      emptyOutDir: true,
      rolldownOptions: {
        input: join(src, `${name}.js`),
        // The entry keeps its exports, or the build would shake the table away
        preserveEntrySignatures: "strict",
      },
    },
  });
}
const css = transform({
  filename: "styles.css",
  code: readFileSync(join(root, "dist", "styles.css")),
  minify: true,
}).code;
writeFileSync(join(out, "styles.min.css"), css);
