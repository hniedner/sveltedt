import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Component } from "svelte";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { createServer } from "vite";

// The body Svelte's server renderer writes for a fixture under test/, in the simulated-DOM test that hydrates it. That
// test compiles components for the client, so the server build comes from a second Vite server with the same Svelte
// plugin and svelte.config.js; it renders through that build's own copy of svelte/server. In the async unit run
// (vitest.async.config.ts sets SVELTEDT_ASYNC) it compiles with `experimental.async` too, so a hydration test pairs the
// two compiles as an adopter's build does. `conditions` replaces the server build's resolve conditions, with this
// package's one dependency, esm-env, bundled under them as an adopter's bundler does (a Cloudflare Workers build
// resolves `browser` on the server)
export async function serverBody(
  fixture: string,
  props: Record<string, unknown> = {},
  conditions?: string[],
): Promise<string> {
  // Its own cache of pre-bundled dependencies, new for each call and removed after it: the shared one under
  // node_modules/.vite is rewritten by whichever test file's server discovers a dependency last, and the servers of
  // other files loading from it are then refused as outdated ("a new version of the pre-bundle", measured in CI and
  // in about one of six cold local runs of the server-render files); with conditions the bundle differs as well. A new
  // one is also the cold cache CI starts with
  const cacheDir = await mkdtemp(join(tmpdir(), "sveltedt-ssr-"));
  const server = await createServer({
    configFile: false,
    // Vitest runs from the project root
    root: process.cwd(),
    logLevel: "silent",
    plugins: [
      process.env.SVELTEDT_ASYNC === "1"
        ? svelte({
            configFile: false,
            compilerOptions: { runes: true, experimental: { async: true } },
          })
        : svelte(),
    ],
    cacheDir,
    ...(conditions && {
      ssr: { noExternal: ["esm-env"], resolve: { conditions } },
    }),
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
  }).catch(async (error: unknown) => {
    await rm(cacheDir, { recursive: true, force: true });
    throw error;
  });
  try {
    // The conditions reached the bundle: esm-env's BROWSER is what they say, else a render under them proves nothing
    if (conditions) {
      const { BROWSER } = (await server.ssrLoadModule(
        "esm-env",
      )) as typeof import("esm-env");
      if (BROWSER !== conditions.includes("browser"))
        throw new Error(
          `could not check: esm-env's BROWSER is ${String(BROWSER)} under the conditions ${conditions.join(", ")}`,
        );
    }
    const { render } = (await server.ssrLoadModule(
      "svelte/server",
    )) as typeof import("svelte/server");
    const { default: component } = (await server.ssrLoadModule(
      `/test/${fixture}`,
    )) as { default: Component<Record<string, unknown>> };
    return render(component, { props }).body;
  } finally {
    await server.close();
    await rm(cacheDir, { recursive: true, force: true });
  }
}

// Puts a server body into `target` as a browser gets the page: parsed inside a body, so that its leading comment, one of
// Svelte's hydration marks, lands in the body and not before it. The one file that may parse markup (PRD-S2 keeps raw
// HTML out of what a consumer runs; no file under test/ is published).
export function plant(target: HTMLElement, body: string): void {
  const page = new DOMParser().parseFromString(
    `<!doctype html><body>${body}`,
    "text/html",
  );
  target.append(...page.body.childNodes);
}
