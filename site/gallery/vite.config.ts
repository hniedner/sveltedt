import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { docs } from "./docs.ts";
import { highlight } from "./highlight.ts";

// Writes the site's listener (PRD-S1) into the gallery's folder as a plain file: the gallery has no public folder of its
// own, so that it publishes nothing of the test site's (its host stylesheet, its vendored files)
const listener = (): Plugin => ({
  name: "gallery-listener",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "csp-listener.js",
      source: readFileSync(
        join(import.meta.dirname, "..", "public", "csp-listener.js"),
      ),
    });
  },
});

// The gallery's build (spec/site.md, section 14): the pages of site/gallery into the build folder's gallery folder,
// the only folder published to GitHub Pages. The site's build (site/vite.config.ts) runs it after its own.
export default defineConfig({
  root: import.meta.dirname,
  // Relative URLs for the files Vite bundles: Pages serves the gallery under /sveltedt/,
  // the site's server under /gallery/
  base: "./",
  publicDir: false,
  // The Svelte options come from the repository's one svelte.config.js, as in the site's build
  // Tailwind compiles only the stylesheets that import it (the Tailwind 4 example's)
  // The source tabs' highlighting runs here, at build time (highlight.ts), and the documentation pages are written
  // here (docs.ts), so whatever publishes the gallery's folder publishes them
  plugins: [
    highlight(),
    tailwindcss(),
    svelte({ configFile: "../../svelte.config.js" }),
    listener(),
    docs(),
  ],
  build: {
    // Every asset as a file: the strict policy refuses a data: URL, which Vite writes for a small one by default
    assetsInlineLimit: 0,
    outDir: join(import.meta.dirname, "..", "dist", "gallery"),
    emptyOutDir: true,
    rollupOptions: {
      input: [
        join(import.meta.dirname, "index.html"),
        join(import.meta.dirname, "staff.html"),
        join(import.meta.dirname, "plain.html"),
        join(import.meta.dirname, "tailwind.html"),
        join(import.meta.dirname, "shadcn.html"),
        join(import.meta.dirname, "daisyui.html"),
        join(import.meta.dirname, "bootstrap.html"),
      ],
    },
  },
});
