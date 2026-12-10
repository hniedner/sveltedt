import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, defineConfig, type Plugin, type ResolvedConfig } from "vite";

// Writes the package's stylesheet to the build folder as the file the package ships, unbundled and unminified: the host
// pages of THEME-10 link it as a static file. Read through the package's export, so the release preview's copy
// (scripts/preview.ts, PREV-01) writes the tarball's file and the workspace writes src/lib's
const packageStylesheet = (): Plugin => ({
  name: "package-stylesheet",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "sdt/styles.css",
      source: readFileSync(
        fileURLToPath(import.meta.resolve("@coding_doc/sveltedt/styles.css")),
      ),
    });
  },
});

// Builds the gallery (spec/site.md, section 14) once the site's own build has written its files, so every build of the
// site (`pnpm site:build`, the gate's site step, the release preview, diff-coverage's own copy) writes the gallery too,
// into the folder `gallery` of the site's output folder. `writeBundle` runs only after a write that succeeded, so a
// failed site build is reported as itself. Only in a build: the hook does not run under the dev server.
const gallery = (): Plugin => {
  let site: ResolvedConfig["build"] | undefined;
  let outDir = "";
  return {
    name: "gallery",
    apply: "build",
    configResolved(config) {
      site = config.build;
      outDir = resolve(config.root, config.build.outDir);
    },
    // The site build's source map and minify settings too: diff-coverage's copy maps the gallery's scripts as well
    async writeBundle() {
      await build({
        configFile: join(import.meta.dirname, "gallery", "vite.config.ts"),
        build: {
          outDir: join(outDir, "gallery"),
          sourcemap: site?.sourcemap,
          minify: site?.minify,
        },
      });
    },
  };
};

// Builds the pages of site/ (index, canary, sort, sort-plain, pager, pager-plain, filters, filter-dialog, slow,
// slow-plain, table, table-plain, connection, local, example, panels, columns, select, sticky, new, budget,
// budget-local, budget-memory and the four host pages) and what they load into site/dist, the folder site/server.ts
// serves.
// The Svelte options come from the repository's one svelte.config.js.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [
    tailwindcss(),
    svelte({ configFile: "../svelte.config.js" }),
    packageStylesheet(),
    gallery(),
  ],
  build: {
    rollupOptions: {
      input: [
        join(import.meta.dirname, "index.html"),
        join(import.meta.dirname, "canary.html"),
        join(import.meta.dirname, "sort.html"),
        join(import.meta.dirname, "sort-plain.html"),
        join(import.meta.dirname, "pager.html"),
        join(import.meta.dirname, "pager-plain.html"),
        join(import.meta.dirname, "filters.html"),
        join(import.meta.dirname, "filter-dialog.html"),
        join(import.meta.dirname, "slow.html"),
        join(import.meta.dirname, "slow-plain.html"),
        join(import.meta.dirname, "table.html"),
        join(import.meta.dirname, "table-plain.html"),
        join(import.meta.dirname, "connection.html"),
        join(import.meta.dirname, "local.html"),
        join(import.meta.dirname, "example.html"),
        join(import.meta.dirname, "panels.html"),
        join(import.meta.dirname, "columns.html"),
        join(import.meta.dirname, "select.html"),
        join(import.meta.dirname, "sticky.html"),
        join(import.meta.dirname, "full.html"),
        join(import.meta.dirname, "new.html"),
        join(import.meta.dirname, "budget.html"),
        join(import.meta.dirname, "budget-local.html"),
        join(import.meta.dirname, "budget-memory.html"),
        join(import.meta.dirname, "host-none.html"),
        join(import.meta.dirname, "host-bootstrap.html"),
        join(import.meta.dirname, "host-none-app.html"),
        join(import.meta.dirname, "host-none-app-first.html"),
        join(import.meta.dirname, "host-bootstrap-app.html"),
      ],
    },
  },
});
