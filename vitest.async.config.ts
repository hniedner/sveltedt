import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

// The unit run compiled with Svelte's `experimental.async` (#691): an adopter's own compiler options apply to this
// package's .svelte files, so a behaviour that must hold in both modes is run here as well. The gate's test step runs
// this config beside vitest.config.ts, with the same forced flags
export default defineConfig({
  plugins: [svelte({ configFile: "test/async/svelte.config.js" })],
  // As in vitest.config.ts: the client build of Svelte under jsdom (decision 001)
  resolve: { conditions: ["browser"] },
  test: {
    environment: "jsdom",
    include: ["test/async/**/*.test.ts"],
    setupFiles: ["./test/vitest-setup.ts"],
    expect: { requireAssertions: true },
  },
});
